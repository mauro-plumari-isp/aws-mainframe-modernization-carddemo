package com.carddemo.domain.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

/** CVACT03Y CARD-XREF-RECORD (CARDXREF KSDS key XREF-CARD-NUM, AIX CXACAIX on XREF-ACCT-ID). */
@Data
@Builder(toBuilder = true)
@NoArgsConstructor
@AllArgsConstructor
@Document("card_xref")
public class CardXref {
    @Id
    private String cardNum;
    @Indexed
    private Long custId;
    @Indexed
    private Long acctId;
}
