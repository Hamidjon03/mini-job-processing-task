import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MetricsController } from './metrics.controller';
import { Task } from './task.entity';
import { TasksController } from './tasks.controller';
import { TasksService } from './tasks.service';

@Module({
    imports: [
        TypeOrmModule.forFeature([Task]),
        BullModule.registerQueue({
            name: 'tasks-queue',
        }),
    ],
    controllers: [TasksController, MetricsController],
    providers: [TasksService],
    exports: [TasksService, BullModule],
})
export class TasksModule { }
