package com.carddemo.domain.model;

import java.time.LocalDate;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.annotation.Version;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

/** CVACT02Y CARD-RECORD (CARDDATA KSDS key CARD-NUM, AIX CARDAIX on CARD-ACCT-ID). */
@Data
@Builder(toBuilder = true)
@NoArgsConstructor
@AllArgsConstructor
@Document("cards")
public class Card {
    @Id
    private String cardNum;
    @Indexed
    private Long acctId;
    private Integer cvvCd;
    private String embossedName;
    private LocalDate expirationDate;
    private String activeStatus;
    @Version
    private Long version;
}
