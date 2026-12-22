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

/** CVCUS01Y CUSTOMER-RECORD (CUSTDATA KSDS, key CUST-ID). */
@Data
@Builder(toBuilder = true)
@NoArgsConstructor
@AllArgsConstructor
@Document("customers")
public class Customer {
    @Id
    private Long custId;
    private String firstName;
    private String middleName;
    private String lastName;
    private String addrLine1;
    private String addrLine2;
    private String addrLine3;
    private String addrStateCd;
    private String addrCountryCd;
    private String addrZip;
    private String phoneNum1;
    private String phoneNum2;
    /** PIC 9(09), kept as a 9-digit string to preserve leading zeros. */
    @Indexed
    private String ssn;
    private String govtIssuedId;
    private LocalDate dob;
    private String eftAccountId;
    private String priCardHolderInd;
    private Integer ficoCreditScore;
    @Version
    private Long version;
}
