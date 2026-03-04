import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TaskPriority } from '../enums/task-priority.enum';
import { TaskStatus } from '../enums/task-status.enum';

export class TaskResponseDto {
    @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
    id: string;

    @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440001' })
    userId: string;

    @ApiProperty({ example: 'email' })
    type: string;

    @ApiProperty({ enum: TaskPriority, example: TaskPriority.NORMAL })
    priority: TaskPriority;

    @ApiProperty({ example: { to: 'user@example.com', subject: 'Hello' } })
    payload: Record<string, unknown>;

    @ApiProperty({ enum: TaskStatus, example: TaskStatus.PENDING })
    status: TaskStatus;

    @ApiProperty({ example: 'unique-key-12345' })
    idempotencyKey: string;

    @ApiProperty({ example: 0 })
    attempts: number;

    @ApiPropertyOptional({ example: null })
    lastError: string | null;

    @ApiPropertyOptional({ example: '2026-03-05T10:00:00Z' })
    scheduledAt: Date | null;

    @ApiPropertyOptional({ example: null })
    startedAt: Date | null;

    @ApiPropertyOptional({ example: null })
    completedAt: Date | null;

    @ApiProperty({ example: '2026-03-04T12:00:00Z' })
    createdAt: Date;

    @ApiProperty({ example: '2026-03-04T12:00:00Z' })
    updatedAt: Date;
}

export class PaginatedTasksResponseDto {
    @ApiProperty({ type: [TaskResponseDto] })
    data: TaskResponseDto[];

    @ApiProperty({ example: 50 })
    total: number;

    @ApiProperty({ example: 1 })
    page: number;

    @ApiProperty({ example: 20 })
    limit: number;

    @ApiProperty({ example: 3 })
    totalPages: number;
}
