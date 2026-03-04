import {
    ConflictException,
    ForbiddenException,
    Injectable,
    Logger,
    NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserRole } from '../users/enums/user-role.enum';
import { CreateTaskDto } from './dto/create-task.dto';
import { ListTasksQueryDto } from './dto/list-tasks-query.dto';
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
    ) { }

    /**
     * Create a new task with idempotency guarantee.
     * If a task with the same idempotency_key already exists, return the existing task.
     */
    async create(dto: CreateTaskDto, user: CurrentUser): Promise<Task> {
        // Check idempotency — if task with this key exists, return it
        const existingTask = await this.tasksRepository.findOne({
            where: { idempotencyKey: dto.idempotencyKey },
        });

        if (existingTask) {
            this.logger.log(
                `Idempotent request: task with key "${dto.idempotencyKey}" already exists`,
            );
            return existingTask;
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

            return await this.tasksRepository.save(task);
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
                if (task) return task;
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

        // TODO: Remove from BullMQ queue when Worker phase is implemented

        return this.tasksRepository.save(task);
    }

    /**
     * Find a single task by ID (for future use by worker/admin).
     */
    async findOne(taskId: string): Promise<Task | null> {
        return this.tasksRepository.findOne({ where: { id: taskId } });
    }
}
