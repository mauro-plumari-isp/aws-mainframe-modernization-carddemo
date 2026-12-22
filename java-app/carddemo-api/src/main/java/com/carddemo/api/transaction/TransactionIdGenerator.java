package com.carddemo.api.transaction;

import com.carddemo.domain.repository.TransactionRepository;
import java.util.Locale;
import org.springframework.stereotype.Component;

/** STARTBR HIGH-VALUES / READPREV / ADD 1 on TRANSACT (COTRN02C, COBIL00C). */
@Component
public class TransactionIdGenerator {

    private final TransactionRepository transactions;

    public TransactionIdGenerator(TransactionRepository transactions) {
        this.transactions = transactions;
    }

    public synchronized String next() {
        long last = transactions.findFirstByTranIdRegexOrderByTranIdDesc("^[0-9]{16}$")
                .map(t -> Long.parseLong(t.getTranId().trim()))
                .orElse(0L);
        return String.format(Locale.ROOT, "%016d", last + 1);
    }
}
