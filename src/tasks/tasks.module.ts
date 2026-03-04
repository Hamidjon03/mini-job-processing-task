import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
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
    controllers: [TasksController],
    providers: [TasksService],
    exports: [TasksService, BullModule],
})
export class TasksModule { }
