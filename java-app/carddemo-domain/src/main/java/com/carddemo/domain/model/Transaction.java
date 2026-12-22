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

/** CVTRA05Y TRAN-RECORD (TRANSACT KSDS, key TRAN-ID). */
@Data
@Builder(toBuilder = true)
@NoArgsConstructor
@AllArgsConstructor
@Document("transactions")
public class Transaction {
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
    @Indexed
    private String cardNum;
    private LocalDateTime origTs;
    @Indexed
    private LocalDateTime procTs;
}
