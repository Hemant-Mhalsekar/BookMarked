package com.bookmarked.tidb;

import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;

/** Every MySQL migration needs a TiDB twin, or a TiDB deployment silently misses a schema change. */
class MigrationParityTest {

    private static List<String> names(String dir) throws IOException {
        try (Stream<Path> files = Files.list(Path.of("src/main/resources/db", dir))) {
            return files.map(p -> p.getFileName().toString()).filter(n -> n.endsWith(".sql")).sorted().toList();
        }
    }

    @Test
    void the_tidb_folder_has_the_same_migrations() throws IOException {
        List<String> mysql = names("migration");
        assertThat(mysql).isNotEmpty();
        assertThat(names("migration-tidb")).containsExactlyElementsOf(mysql);
    }
}
