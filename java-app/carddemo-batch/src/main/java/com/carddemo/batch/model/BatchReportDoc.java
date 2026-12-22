package com.carddemo.batch.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Document("batch_reports")
public class BatchReportDoc {
    @Id
    private String executionId;
    private String startDate;
    private String endDate;
    private String text;
}
