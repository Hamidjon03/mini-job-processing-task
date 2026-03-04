import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { TasksModule } from '../tasks/tasks.module';
import { MockService } from './mock.service';
import { TasksProcessor } from './tasks.processor';

@Module({
    imports: [
        // Register the same queue for processing
        BullModule.registerQueue({
            name: 'tasks-queue',
        }),
        TasksModule, // Import TasksModule to use TasksService for status updates
    ],
    providers: [MockService, TasksProcessor],
})
export class WorkerModule { }
