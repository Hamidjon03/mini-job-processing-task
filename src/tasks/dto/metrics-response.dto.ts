import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class StatusCountDto {
    @ApiProperty({ example: 10, description: 'Number of PENDING tasks' })
    PENDING?: number;

    @ApiProperty({ example: 3, description: 'Number of PROCESSING tasks' })
    PROCESSING?: number;

    @ApiProperty({ example: 50, description: 'Number of COMPLETED tasks' })
    COMPLETED?: number;

    @ApiProperty({ example: 5, description: 'Number of FAILED tasks' })
    FAILED?: number;

    @ApiProperty({ example: 2, description: 'Number of CANCELLED tasks' })
    CANCELLED?: number;
}

export class MetricsResponseDto {
    @ApiProperty({ example: 70, description: 'Total number of tasks in the system' })
    totalTasks: number;

    @ApiProperty({
        type: StatusCountDto,
        description: 'Task counts grouped by status',
        example: { PENDING: 10, PROCESSING: 3, COMPLETED: 50, FAILED: 5, CANCELLED: 2 },
    })
    byStatus: Record<string, number>;

    @ApiProperty({
        description: 'Task counts grouped by type',
        example: { email: 40, report: 20, notification: 10 },
    })
    byType: Record<string, number>;

    @ApiPropertyOptional({
        example: 3245.67,
        description: 'Average processing time in milliseconds (only for COMPLETED tasks)',
        nullable: true,
    })
    avgProcessingTimeMs: number | null;
}
