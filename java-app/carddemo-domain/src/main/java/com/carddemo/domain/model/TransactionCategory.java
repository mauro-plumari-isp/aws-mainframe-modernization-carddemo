package com.carddemo.domain.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.mapping.Document;

/** CVTRA04Y TRAN-CAT-RECORD (TRANCATG KSDS, key TRAN-TYPE-CD + TRAN-CAT-CD). */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Document("transaction_categories")
@CompoundIndex(name = "type_cat", def = "{'typeCd': 1, 'catCd': 1}", unique = true)
public class TransactionCategory {
    /** VSAM key image: type(2) + cat(4), e.g. {@code 010001}. */
    @Id
    private String id;
    private String typeCd;
    private Integer catCd;
    private String description;

    public static String key(String typeCd, int catCd) {
        return typeCd + String.format("%04d", catCd);
    }
}
