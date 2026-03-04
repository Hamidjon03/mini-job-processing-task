import { InjectQueue } from '@nestjs/bullmq';
import {
    ConflictException,
    ForbiddenException,
    Injectable,
    Logger,
    NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Queue } from 'bullmq';
import { Repository } from 'typeorm';
import { UserRole } from '../users/enums/user-role.enum';
import { CreateTaskDto } from './dto/create-task.dto';
import { ListTasksQueryDto } from './dto/list-tasks-query.dto';
import { MetricsResponseDto } from './dto/metrics-response.dto';
import { PaginatedTasksResponseDto } from './dto/task-response.dto';
import { TaskStatus } from './enums/task-status.enum';
import { Task } from './task.entity';

interface CurrentUser {
    id: string;
    role: UserRole;
}

@Injectable()
export class TasksService {
    private readonly logger = new Logger(TasksService.name);

    constructor(
        @InjectRepository(Task)
        private readonly tasksRepository: Repository<Task>,
        @InjectQueue('tasks-queue')
        private readonly tasksQueue: Queue,
    ) { }

    /**
     * Create a new task with idempotency guarantee.
     * If a task with the same idempotency_key already exists, return the existing task.
     */
    async create(dto: CreateTaskDto, user: CurrentUser): Promise<{ task: Task; isNew: boolean }> {
        // Check idempotency — if task with this key exists, return it
        const existingTask = await this.tasksRepository.findOne({
            where: { idempotencyKey: dto.idempotencyKey },
        });

        if (existingTask) {
            this.logger.log(
                `Idempotent request: task with key "${dto.idempotencyKey}" already exists`,
            );
            return { task: existingTask, isNew: false };
        }

        try {
            const task = this.tasksRepository.create({
                userId: user.id,
                type: dto.type,
                priority: dto.priority,
                payload: dto.payload,
                idempotencyKey: dto.idempotencyKey,
                scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : null,
            });

            const savedTask = await this.tasksRepository.save(task);

            // Calculate delay if scheduledAt is provided
            let delay = 0;
            if (savedTask.scheduledAt) {
                const now = new Date().getTime();
                const scheduledTime = savedTask.scheduledAt.getTime();
                delay = Math.max(0, scheduledTime - now);
            }

            // Map string priority to numerical values for BullMQ
            // BullMQ priority: 1 is highest
            const priorityMap: Record<string, number> = {
                high: 1,
                normal: 5,
                low: 10,
            };

            // Push to BullMQ
            await this.tasksQueue.add(
                savedTask.type, // Job name
                { taskId: savedTask.id, payload: savedTask.payload }, // Job data
                {
                    jobId: savedTask.idempotencyKey, // BullMQ level idempotency
                    delay,
                    priority: priorityMap[savedTask.priority],
                },
            );

            return { task: savedTask, isNew: true };
        } catch (error) {
            // Race condition: another request created the same key between our check and insert
            // DB UNIQUE constraint catches this — we handle it gracefully
            if ((error as any)?.code === '23505') {
                this.logger.log(
                    `Idempotency race condition caught for key "${dto.idempotencyKey}"`,
                );
                const task = await this.tasksRepository.findOne({
                    where: { idempotencyKey: dto.idempotencyKey },
                });
                if (task) return { task, isNew: false };
            }
            throw error;
        }
    }

    /**
     * List tasks with filtering, pagination, and ownership enforcement.
     * Non-admin users see only their own tasks.
     */
    async findAll(
        query: ListTasksQueryDto,
        user: CurrentUser,
    ): Promise<PaginatedTasksResponseDto> {
        const { status, type, dateFrom, dateTo, page = 1, limit = 20 } = query;

        const qb = this.tasksRepository.createQueryBuilder('task');

        // Ownership: non-admin users see only their own tasks
        if (user.role !== UserRole.ADMIN) {
            qb.andWhere('task.userId = :userId', { userId: user.id });
        }

        // Filters
        if (status) {
            qb.andWhere('task.status = :status', { status });
        }
        if (type) {
            qb.andWhere('task.type = :type', { type });
        }
        if (dateFrom) {
            qb.andWhere('task.createdAt >= :dateFrom', { dateFrom: new Date(dateFrom) });
        }
        if (dateTo) {
            qb.andWhere('task.createdAt <= :dateTo', { dateTo: new Date(dateTo) });
        }

        // Ordering and pagination
        qb.orderBy('task.createdAt', 'DESC');
        qb.skip((page - 1) * limit);
        qb.take(limit);

        const [data, total] = await qb.getManyAndCount();

        return {
            data,
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit),
        };
    }

    /**
     * Cancel a PENDING task.
     * Users can cancel their own, ADMIN can cancel any.
     */
    async cancel(taskId: string, user: CurrentUser): Promise<Task> {
        const task = await this.tasksRepository.findOne({
            where: { id: taskId },
        });

        if (!task) {
            throw new NotFoundException('Task not found');
        }

        // Ownership check: non-admin users can only cancel their own tasks
        if (user.role !== UserRole.ADMIN && task.userId !== user.id) {
            throw new ForbiddenException('You can only cancel your own tasks');
        }

        if (task.status !== TaskStatus.PENDING) {
            throw new ConflictException(
                `Cannot cancel task with status "${task.status}". Only PENDING tasks can be cancelled.`,
            );
        }

        task.status = TaskStatus.CANCELLED;

        // Remove from BullMQ queue to prevent it from being processed
        // BullMQ uses jobId which we set to idempotencyKey
        try {
            const job = await this.tasksQueue.getJob(task.idempotencyKey);
            if (job) {
                await job.remove();
                this.logger.log(`Job manually removed from queue for task ${taskId}`);
            }
        } catch (err) {
            this.logger.error(`Failed to remove job from queue for task ${taskId}`, err);
        }

        return this.tasksRepository.save(task);
    }

    /**
     * Reprocess a FAILED task. (Admin Only)
     */
    async reprocess(taskId: string, user: CurrentUser): Promise<Task> {
        if (user.role !== UserRole.ADMIN) {
            throw new ForbiddenException('Only administrators can reprocess tasks');
        }

        const task = await this.tasksRepository.findOne({ where: { id: taskId } });
        if (!task) {
            throw new NotFoundException('Task not found');
        }

        if (task.status !== TaskStatus.FAILED) {
            throw new ConflictException('Only FAILED tasks can be reprocessed');
        }

        // Reset counters and status
        task.status = TaskStatus.PENDING;
        task.attempts = 0;
        task.lastError = null;
        task.startedAt = null;
        task.completedAt = null;
        task.scheduledAt = new Date(); // Process immediately

        const savedTask = await this.tasksRepository.save(task);

        const priorityMap: Record<string, number> = {
            high: 1,
            normal: 5,
            low: 10,
        };

        // Re-add to BullMQ queue
        await this.tasksQueue.add(
            savedTask.type, // Job name
            { taskId: savedTask.id, payload: savedTask.payload }, // Job data
            {
                jobId: `${savedTask.idempotencyKey}-retry-${Date.now()}`, // Prevent dupe ID collision in BullMQ
                priority: priorityMap[savedTask.priority],
            },
        );

        this.logger.log(`Task ${savedTask.id} queued for reprocessing by admin`);
        return savedTask;
    }

    /**
     * Get system-wide metrics (Admin Only)
     */
    async getMetrics(user: CurrentUser): Promise<MetricsResponseDto> {
        if (user.role !== UserRole.ADMIN) {
            throw new ForbiddenException('Only administrators can view metrics');
        }

        const statusCounts = await this.tasksRepository
            .createQueryBuilder('task')
            .select('task.status', 'status')
            .addSelect('COUNT(task.id)', 'count')
            .groupBy('task.status')
            .getRawMany();

        const typeCounts = await this.tasksRepository
            .createQueryBuilder('task')
            .select('task.type', 'type')
            .addSelect('COUNT(task.id)', 'count')
            .groupBy('task.type')
            .getRawMany();

        // Calculate average processing time for COMPLETED tasks (in milliseconds)
        const avgResult = await this.tasksRepository
            .createQueryBuilder('task')
            .select(
                'AVG(EXTRACT(EPOCH FROM (task.completed_at - task.started_at)) * 1000)',
                'avgMs',
            )
            .where('task.status = :status', { status: TaskStatus.COMPLETED })
            .andWhere('task.started_at IS NOT NULL')
            .andWhere('task.completed_at IS NOT NULL')
            .getRawOne();

        // Convert raw results to easy-to-read objects
        const byStatus = statusCounts.reduce((acc, curr) => ({ ...acc, [curr.status]: Number(curr.count) }), {});
        const byType = typeCounts.reduce((acc, curr) => ({ ...acc, [curr.type]: Number(curr.count) }), {});

        return {
            totalTasks: statusCounts.reduce((total, curr) => total + Number(curr.count), 0),
            byStatus,
            byType,
            avgProcessingTimeMs: avgResult?.avgMs ? Math.round(Number(avgResult.avgMs) * 100) / 100 : null,
        };
    }

    /**
     * Find a single task by ID (for future use by worker/admin).
     */
    async findOne(taskId: string): Promise<Task | null> {
        return this.tasksRepository.findOne({ where: { id: taskId } });
    }

    /**
     * Find a task by its idempotency key.
     */
    async findByIdempotencyKey(key: string): Promise<Task | null> {
        return this.tasksRepository.findOne({ where: { idempotencyKey: key } });
    }

    /**
     * Set task to PROCESSING and record start time.
     */
    async startProcessing(taskId: string): Promise<void> {
        await this.tasksRepository.update(
            { id: taskId },
            {
                status: TaskStatus.PROCESSING,
                startedAt: new Date(),
            },
        );
    }

    /**
     * Mark task as COMPLETED.
     */
    async completeTask(taskId: string): Promise<void> {
        await this.tasksRepository.update(
            { id: taskId },
            {
                status: TaskStatus.COMPLETED,
                completedAt: new Date(),
            },
        );
    }

    /**
     * Increment attempts and save the latest error message without changing status.
     * Used when a task fails but will be retried.
     */
    async recordAttempt(taskId: string, error: string): Promise<void> {
        await this.tasksRepository.increment({ id: taskId }, 'attempts', 1);
        await this.tasksRepository.update({ id: taskId }, { lastError: error });
    }

    /**
     * Mark task as permanently FAILED (DLQ).
     */
    async markAsFailed(taskId: string, error: string): Promise<void> {
        await this.tasksRepository.update(
            { id: taskId },
            {
                status: TaskStatus.FAILED,
                lastError: error,
            },
        );
    }
}
