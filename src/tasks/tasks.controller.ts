import {
    Body,
    Controller,
    Get,
    HttpStatus,
    Param,
    ParseUUIDPipe,
    Post,
    Query,
    Res,
    UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import {
    ApiBearerAuth,
    ApiConflictResponse,
    ApiCreatedResponse,
    ApiForbiddenResponse,
    ApiNotFoundResponse,
    ApiOkResponse,
    ApiOperation,
    ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { UserRole } from '../users/enums/user-role.enum';
import { CreateTaskDto } from './dto/create-task.dto';
import { ListTasksQueryDto } from './dto/list-tasks-query.dto';
import {
    PaginatedTasksResponseDto,
    TaskResponseDto,
} from './dto/task-response.dto';
import { TasksService } from './tasks.service';

@ApiTags('Tasks')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('tasks')
export class TasksController {
    constructor(private readonly tasksService: TasksService) { }

    @Post()
    @ApiOperation({ summary: 'Create a new task' })
    @ApiCreatedResponse({
        description: 'Task created successfully (returns 201)',
        type: TaskResponseDto,
    })
    @ApiOkResponse({
        description: 'Task already exists, returned idempotent result (returns 200)',
        type: TaskResponseDto,
    })
    @ApiConflictResponse({ description: 'Idempotency conflict' })
    async create(
        @Body() dto: CreateTaskDto,
        @CurrentUser() user: { id: string; role: UserRole },
        @Res({ passthrough: true }) res: Response,
    ): Promise<TaskResponseDto> {
        const { task, isNew } = await this.tasksService.create(dto, user);

        // Dynamically set status code: 201 for Created, 200 for OK
        res.status(isNew ? HttpStatus.CREATED : HttpStatus.OK);

        return task;
    }

    @Get()
    @ApiOperation({
        summary: 'List tasks with filters and pagination',
        description: 'Non-admin users see only their own tasks',
    })
    @ApiOkResponse({
        description: 'Paginated task list',
        type: PaginatedTasksResponseDto,
    })
    async findAll(
        @Query() query: ListTasksQueryDto,
        @CurrentUser() user: { id: string; role: UserRole },
    ): Promise<PaginatedTasksResponseDto> {
        return this.tasksService.findAll(query, user);
    }

    @Post(':id/cancel')
    @ApiOperation({
        summary: 'Cancel a PENDING task',
        description: 'Users can cancel their own tasks, ADMIN can cancel any',
    })
    @ApiOkResponse({ description: 'Task cancelled', type: TaskResponseDto })
    @ApiNotFoundResponse({ description: 'Task not found' })
    @ApiForbiddenResponse({ description: 'Not allowed to cancel this task' })
    @ApiConflictResponse({ description: 'Task is not in PENDING status' })
    async cancel(
        @Param('id', ParseUUIDPipe) id: string,
        @CurrentUser() user: { id: string; role: UserRole },
    ): Promise<TaskResponseDto> {
        return this.tasksService.cancel(id, user);
    }

    @Post(':id/reprocess')
    @Roles(UserRole.ADMIN)
    @ApiOperation({
        summary: 'Reprocess a FAILED task (Admin Only)',
        description: 'Resets task counters and puts it back into the queue',
    })
    @ApiOkResponse({ description: 'Task queued for reprocessing', type: TaskResponseDto })
    @ApiNotFoundResponse({ description: 'Task not found' })
    @ApiForbiddenResponse({ description: 'Admin access required' })
    @ApiConflictResponse({ description: 'Task is not FAILED' })
    async reprocess(
        @Param('id', ParseUUIDPipe) id: string,
        @CurrentUser() user: { id: string; role: UserRole },
    ): Promise<TaskResponseDto> {
        return this.tasksService.reprocess(id, user);
    }
}
