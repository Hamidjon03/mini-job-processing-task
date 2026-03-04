import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
    IsDateString,
    IsEnum,
    IsNotEmpty,
    IsObject,
    IsOptional,
    IsString,
    MaxLength,
} from 'class-validator';
import { TaskPriority } from '../enums/task-priority.enum';

export class CreateTaskDto {
    @ApiProperty({ example: 'email', description: 'Task type (e.g. email, report)' })
    @IsString()
    @IsNotEmpty()
    @MaxLength(100)
    type: string;

    @ApiPropertyOptional({ enum: TaskPriority, default: TaskPriority.NORMAL })
    @IsOptional()
    @IsEnum(TaskPriority)
    priority?: TaskPriority;

    @ApiProperty({ example: { to: 'user@example.com', subject: 'Hello' } })
    @IsObject()
    payload: Record<string, unknown>;

    @ApiProperty({
        example: 'unique-key-12345',
        description: 'Unique key to prevent duplicate task creation',
    })
    @IsString()
    @IsNotEmpty()
    @MaxLength(255)
    idempotencyKey: string;

    @ApiPropertyOptional({
        example: '2026-03-05T10:00:00Z',
        description: 'Schedule task for later execution',
    })
    @IsOptional()
    @IsDateString()
    scheduledAt?: string;
}
