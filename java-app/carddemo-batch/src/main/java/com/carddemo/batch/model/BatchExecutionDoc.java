package com.carddemo.batch.model;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Document("batch_executions")
public class BatchExecutionDoc {
    @Id
    private String executionId;
    @Indexed
    private String jobName;
    private String status;
    private String exitCode;
    @Indexed
    private LocalDateTime startTime;
    private LocalDateTime endTime;
    private Map<String, Object> parameters;
    private List<StepSummary> steps;
    private Map<String, Object> summary;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class StepSummary {
        private String stepName;
        private String status;
        private long readCount;
        private long writeCount;
        private long skipCount;
        private long filterCount;
        private long commitCount;
    }
}
