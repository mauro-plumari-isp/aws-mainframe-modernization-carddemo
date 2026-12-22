package com.carddemo.domain.model;

import java.math.BigDecimal;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.mapping.Document;
import org.springframework.data.mongodb.core.mapping.Field;
import org.springframework.data.mongodb.core.mapping.FieldType;

/** CVTRA02Y DIS-GROUP-RECORD (DISCGRP KSDS, key ACCT-GROUP-ID + TYPE-CD + CAT-CD). */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Document("disclosure_groups")
@CompoundIndex(name = "group_type_cat", def = "{'acctGroupId': 1, 'tranTypeCd': 1, 'tranCatCd': 1}", unique = true)
public class DisclosureGroup {
    public static final String DEFAULT_GROUP = "DEFAULT";

    /** VSAM key image: group(10, space padded) + type(2) + cat(4). */
    @Id
    private String id;
    private String acctGroupId;
    private String tranTypeCd;
    private Integer tranCatCd;
    /** Annual interest rate in percent, PIC S9(04)V99. */
    @Field(targetType = FieldType.DECIMAL128)
    private BigDecimal intRate;

    public static String key(String groupId, String typeCd, int catCd) {
        return String.format("%-10s%s%04d", groupId, typeCd, catCd);
    }
}
