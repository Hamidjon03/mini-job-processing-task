import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { MockModule } from '../mock/mock.module';
import { TasksModule } from '../tasks/tasks.module';
import { TasksEventsListener } from './tasks.events';
import { TasksProcessor } from './tasks.processor';

@Module({
    imports: [
        // Register the same queue for processing
        BullModule.registerQueue({
            name: 'tasks-queue',
        }),
        TasksModule, // Import TasksModule to use TasksService for status updates
        MockModule,  // Import MockModule to use MockService for task processing
    ],
    providers: [TasksProcessor, TasksEventsListener],
})
export class WorkerModule { }
