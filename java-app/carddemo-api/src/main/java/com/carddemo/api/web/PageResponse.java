package com.carddemo.api.web;

import java.util.List;
import java.util.function.Function;
import org.springframework.data.domain.Page;

/** One screen of a CICS browse: PF7 is allowed when hasPrev, PF8 when hasNext. */
public record PageResponse<T>(List<T> content, int page, int size, boolean hasPrev, boolean hasNext) {

    public static <S, T> PageResponse<T> of(Page<S> page, Function<S, T> mapper) {
        return new PageResponse<>(page.getContent().stream().map(mapper).toList(),
                page.getNumber(), page.getSize(), page.hasPrevious(), page.hasNext());
    }
}
