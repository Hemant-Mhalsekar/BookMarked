package com.bookmarked.collection;

import com.bookmarked.auth.security.AuthUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/library/items")
@Tag(name = "My Library", description = "Every book a reader has, wants or has read")
@SecurityRequirement(name = "bearerAuth")
public class CollectionController {

    private final CollectionService collection;

    public CollectionController(CollectionService collection) {
        this.collection = collection;
    }

    @Operation(summary = "My books (status: unread, want_to_read, reading, completed, skipped; ownership: owned, physical, digital)")
    @GetMapping
    public List<CollectionService.Item> list(@AuthenticationPrincipal AuthUser caller,
                                             @RequestParam(required = false) String status,
                                             @RequestParam(required = false) String ownership,
                                             @RequestParam(required = false) String q,
                                             @RequestParam(required = false) String sort) {
        return collection.list(caller, status, ownership, q, sort);
    }

    @Operation(summary = "Counts by reading status and by physical / digital copy")
    @GetMapping("/stats")
    public CollectionService.Stats stats(@AuthenticationPrincipal AuthUser caller) {
        return collection.stats(caller);
    }

    @Operation(summary = "Add a book by ISBN, external search result (source + ref) or store book id")
    @PostMapping
    public ResponseEntity<CollectionService.AddResult> add(@AuthenticationPrincipal AuthUser caller,
                                                           @Valid @RequestBody CollectionService.AddItemRequest req) {
        CollectionService.AddResult result = collection.add(caller, req);
        return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK).body(result);
    }

    @Operation(summary = "One of my books")
    @GetMapping("/{id}")
    public CollectionService.Item get(@AuthenticationPrincipal AuthUser caller, @PathVariable long id) {
        return collection.get(caller, id);
    }

    @Operation(summary = "Change status, copy owned, rating (0 clears), notes or progress")
    @PatchMapping("/{id}")
    public CollectionService.Item update(@AuthenticationPrincipal AuthUser caller, @PathVariable long id,
                                         @Valid @RequestBody CollectionService.UpdateItemRequest req) {
        return collection.update(caller, id, req);
    }

    @Operation(summary = "Remove a book from my library")
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> remove(@AuthenticationPrincipal AuthUser caller, @PathVariable long id) {
        collection.remove(caller, id);
        return ResponseEntity.noContent().build();
    }
}
