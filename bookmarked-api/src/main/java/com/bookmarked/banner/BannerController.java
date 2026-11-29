package com.bookmarked.banner;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@Tag(name = "Banners", description = "Home page hero banners")
public class BannerController {

    private final BannerService banners;

    public BannerController(BannerService banners) {
        this.banners = banners;
    }

    @Operation(summary = "Banners showing on the home page now")
    @GetMapping("/api/banners")
    public List<BannerService.PublicBanner> live() {
        return banners.live();
    }

    @Operation(summary = "All banners, including scheduled and hidden ones")
    @SecurityRequirement(name = "bearerAuth")
    @GetMapping("/api/admin/banners")
    @PreAuthorize("hasAuthority('BANNER_MANAGE')")
    public List<BannerService.Banner> all() {
        return banners.all();
    }

    @Operation(summary = "Add a banner")
    @SecurityRequirement(name = "bearerAuth")
    @PostMapping("/api/admin/banners")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('BANNER_MANAGE')")
    public BannerService.Banner create(@Valid @RequestBody BannerService.BannerRequest req) {
        return banners.create(req);
    }

    @Operation(summary = "Change a banner")
    @SecurityRequirement(name = "bearerAuth")
    @PutMapping("/api/admin/banners/{id}")
    @PreAuthorize("hasAuthority('BANNER_MANAGE')")
    public BannerService.Banner update(@PathVariable long id, @Valid @RequestBody BannerService.BannerRequest req) {
        return banners.update(id, req);
    }

    @Operation(summary = "Delete a banner")
    @SecurityRequirement(name = "bearerAuth")
    @DeleteMapping("/api/admin/banners/{id}")
    @PreAuthorize("hasAuthority('BANNER_MANAGE')")
    public ResponseEntity<Void> delete(@PathVariable long id) {
        banners.delete(id);
        return ResponseEntity.noContent().build();
    }
}
