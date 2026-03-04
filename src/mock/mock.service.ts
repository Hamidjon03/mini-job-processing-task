import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class MockService {
    private readonly logger = new Logger(MockService.name);

    /**
     * Mocks actual background processing (e.g. sending email, calculating report).
     * Takes processing time between 2 and 5 seconds.
     * Fails ~25% of the time to simulate realistic background job errors.
     */
    async processTask(taskId: string, payload: Record<string, unknown>): Promise<void> {
        this.logger.log(`Starting execution for mock task ${taskId}`);

        // Simulate real work duration: 2 to 5 seconds
        const processingTime = Math.floor(Math.random() * 3000) + 2000;

        return new Promise((resolve, reject) => {
            setTimeout(() => {
                // Simulate a 25% failure rate
                const shouldFail = Math.random() < 0.25;

                if (shouldFail) {
                    this.logger.warn(`Mock task ${taskId} failed unexpectedly.`);
                    reject(new Error('Simulated random background processing error'));
                } else {
                    this.logger.log(`Mock task ${taskId} completed successfully in ${processingTime}ms`);
                    resolve();
                }
            }, processingTime);
        });
    }
}
