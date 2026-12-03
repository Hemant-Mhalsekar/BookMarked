package com.bookmarked.series;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@Tag(name = "Series", description = "Series and their reading order")
public class SeriesController {

    private final SeriesService series;

    public SeriesController(SeriesService series) {
        this.series = series;
    }

    @Operation(summary = "A series with its books in reading order")
    @GetMapping("/api/series/{slug}")
    public SeriesService.SeriesView series(@PathVariable String slug) {
        return series.bySlug(slug);
    }

    @Operation(summary = "The series a book belongs to, with its place in each (empty when none)")
    @GetMapping("/api/books/{slug}/series")
    public List<SeriesService.Placement> forBook(@PathVariable String slug) {
        return series.forBook(slug);
    }
}
