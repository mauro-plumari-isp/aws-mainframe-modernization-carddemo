package com.carddemo.domain.model;

import java.math.BigDecimal;
import java.time.LocalDate;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.annotation.Version;
import org.springframework.data.mongodb.core.mapping.Document;
import org.springframework.data.mongodb.core.mapping.Field;
import org.springframework.data.mongodb.core.mapping.FieldType;

/** CVACT01Y ACCOUNT-RECORD (ACCTDATA KSDS, key ACCT-ID). */
@Data
@Builder(toBuilder = true)
@NoArgsConstructor
@AllArgsConstructor
@Document("accounts")
public class Account {
    @Id
    private Long acctId;
    private String activeStatus;
    @Field(targetType = FieldType.DECIMAL128)
    private BigDecimal currBal;
    @Field(targetType = FieldType.DECIMAL128)
    private BigDecimal creditLimit;
    @Field(targetType = FieldType.DECIMAL128)
    private BigDecimal cashCreditLimit;
    private LocalDate openDate;
    private LocalDate expirationDate;
    private LocalDate reissueDate;
    @Field(targetType = FieldType.DECIMAL128)
    private BigDecimal currCycCredit;
    @Field(targetType = FieldType.DECIMAL128)
    private BigDecimal currCycDebit;
    private String addrZip;
    private String groupId;
    @Version
    private Long version;
}
