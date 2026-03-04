import { Controller, Get, UseGuards } from '@nestjs/common';
import {
    ApiBearerAuth,
    ApiForbiddenResponse,
    ApiOkResponse,
    ApiOperation,
    ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { UserRole } from '../users/enums/user-role.enum';
import { MetricsResponseDto } from './dto/metrics-response.dto';
import { TasksService } from './tasks.service';

@ApiTags('Metrics')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('metrics')
export class MetricsController {
    constructor(private readonly tasksService: TasksService) { }

    @Get()
    @Roles(UserRole.ADMIN)
    @ApiOperation({
        summary: 'Get system-wide task metrics (Admin Only)',
        description:
            'Returns total tasks, counts by status, counts by type, and average processing time',
    })
    @ApiOkResponse({
        description: 'System metrics',
        type: MetricsResponseDto,
    })
    @ApiForbiddenResponse({ description: 'Admin access required' })
    async getMetrics(
        @CurrentUser() user: { id: string; role: UserRole },
    ): Promise<MetricsResponseDto> {
        return this.tasksService.getMetrics(user);
    }
}
