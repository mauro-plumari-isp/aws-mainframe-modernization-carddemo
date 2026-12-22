package com.carddemo.batch.model;

import java.time.LocalDateTime;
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
@Document("batch_statements")
public class BatchStatementDoc {
    @Id
    private String id;
    @Indexed
    private Long acctId;
    private String cardNum;
    private Long custId;
    @Indexed
    private String executionId;
    private LocalDateTime generatedAt;
    private String text;
    private String html;
}
