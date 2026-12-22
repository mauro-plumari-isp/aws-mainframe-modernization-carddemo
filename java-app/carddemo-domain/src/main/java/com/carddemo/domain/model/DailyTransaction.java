package com.carddemo.domain.model;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;
import org.springframework.data.mongodb.core.mapping.Field;
import org.springframework.data.mongodb.core.mapping.FieldType;

/**
 * CVTRA06Y DALYTRAN-RECORD (DALYTRAN.PS sequential input of POSTTRAN).
 * {@code status} replaces the consumed sequential file: PENDING until CBTRN02C posts or rejects it.
 */
@Data
@Builder(toBuilder = true)
@NoArgsConstructor
@AllArgsConstructor
@Document("daily_transactions")
public class DailyTransaction {
    public static final String PENDING = "PENDING";
    public static final String POSTED = "POSTED";
    public static final String REJECTED = "REJECTED";

    @Id
    private String tranId;
    private String typeCd;
    private Integer catCd;
    private String source;
    private String description;
    @Field(targetType = FieldType.DECIMAL128)
    private BigDecimal amount;
    private Long merchantId;
    private String merchantName;
    private String merchantCity;
    private String merchantZip;
    private String cardNum;
    private LocalDateTime origTs;
    private LocalDateTime procTs;
    /** Position in the original sequential file, preserving read order. */
    @Indexed
    private Integer seq;
    @Indexed
    @Builder.Default
    private String status = PENDING;
    private Integer rejectReason;
    private String rejectReasonDesc;
}
