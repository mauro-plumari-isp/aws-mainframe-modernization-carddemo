package com.carddemo.batch.model;

import java.math.BigDecimal;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;
import org.springframework.data.mongodb.core.mapping.Field;
import org.springframework.data.mongodb.core.mapping.FieldType;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Document("batch_rejects")
public class BatchRejectDoc {
    @Id
    private String id;
    private String tranId;
    private String cardNum;
    @Field(targetType = FieldType.DECIMAL128)
    private BigDecimal amount;
    private Integer reason;
    private String reasonDesc;
    @Indexed
    private String executionId;
}
