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

/** CVTRA01Y TRAN-CAT-BAL-RECORD (TCATBALF KSDS, key ACCT-ID + TYPE-CD + CAT-CD). */
@Data
@Builder(toBuilder = true)
@NoArgsConstructor
@AllArgsConstructor
@Document("transaction_category_balances")
@CompoundIndex(name = "acct_type_cat", def = "{'acctId': 1, 'typeCd': 1, 'catCd': 1}", unique = true)
public class TransactionCategoryBalance {
    /** VSAM key image: acct(11) + type(2) + cat(4); sorts like the KSDS. */
    @Id
    private String id;
    private Long acctId;
    private String typeCd;
    private Integer catCd;
    @Field(targetType = FieldType.DECIMAL128)
    private BigDecimal balance;

    public static String key(long acctId, String typeCd, int catCd) {
        return String.format("%011d%s%04d", acctId, typeCd, catCd);
    }
}
