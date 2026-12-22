package com.carddemo.domain.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

/** CVTRA03Y TRAN-TYPE-RECORD (TRANTYPE KSDS, key TRAN-TYPE). */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Document("transaction_types")
public class TransactionType {
    @Id
    private String typeCd;
    private String description;
}
