package com.bookmarked.series;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Staff keep series: a name, a description and the books in reading order. */
@RestController
@RequestMapping("/api/admin/series")
@Tag(name = "Admin: series", description = "Series and reading orders")
@SecurityRequirement(name = "bearerAuth")
public class AdminSeriesController {

    private final SeriesService series;

    public AdminSeriesController(SeriesService series) {
        this.series = series;
    }

    @Operation(summary = "All series with how many books each has")
    @GetMapping
    @PreAuthorize("hasAuthority('BOOK_READ')")
    public List<SeriesService.SeriesRow> list() {
        return series.list();
    }

    @Operation(summary = "One series with its books in order (hidden books included)")
    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('BOOK_READ')")
    public SeriesService.AdminSeries get(@PathVariable long id) {
        return series.get(id);
    }

    @Operation(summary = "Create a series; books are listed in reading order")
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('BOOK_WRITE')")
    public SeriesService.AdminSeries create(@Valid @RequestBody SeriesService.SeriesRequest req) {
        return series.create(req);
    }

    @Operation(summary = "Rename a series or change its books and their order")
    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('BOOK_WRITE')")
    public SeriesService.AdminSeries update(@PathVariable long id, @Valid @RequestBody SeriesService.SeriesRequest req) {
        return series.update(id, req);
    }

    @Operation(summary = "Delete a series (its books stay in the shop)")
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority('BOOK_WRITE')")
    public void delete(@PathVariable long id) {
        series.delete(id);
    }
}
