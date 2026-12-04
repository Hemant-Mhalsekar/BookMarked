package com.bookmarked.discovery.finder;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class BookFinderParsingTest {

    private static final JsonMapper JSON = new JsonMapper();

    private static JsonNode json(String s) {
        return JSON.readTree(s.replace('\'', '"'));
    }

    @Test
    void titles_and_authors_match_loosely_but_not_wrongly() {
        assertThat(FinderMatch.sameTitle("Alice's Adventures in Wonderland", "Alice’s adventures in wonderland")).isTrue();
        assertThat(FinderMatch.sameTitle("The Man Who Was Thursday", "Man Who Was Thursday: A Nightmare")).isTrue();
        assertThat(FinderMatch.sameTitle("Emma", "Emma and the Vampires")).isFalse();
        assertThat(FinderMatch.sameAuthor("Lewis Carroll", List.of("Carroll, Lewis"))).isTrue();
        assertThat(FinderMatch.sameAuthor("Jane Austen", List.of("Seth Grahame-Smith"))).isFalse();
        assertThat(FinderMatch.sameAuthor(null, List.of("Anyone"))).isTrue();
    }

    @Test
    void gutenberg_free_copies_say_whether_they_are_free_in_india() {
        JsonNode body = json("""
                {'results':[
                  {'id':11,'title':'Alice\\u2019s Adventures in Wonderland','copyright':false,
                   'authors':[{'name':'Carroll, Lewis','birth_year':1832,'death_year':1898}],
                   'formats':{'application/epub+zip':'http://www.gutenberg.org/ebooks/11.epub3.images'}},
                  {'id':99,'title':'Alice in Zombieland','copyright':false,'authors':[{'name':'Carroll, Lewis'}],'formats':{}},
                  {'id':12,'title':'Alice\\u2019s Adventures in Wonderland','copyright':true,'authors':[{'name':'Carroll, Lewis'}],'formats':{}}
                ]}""");
        List<FinderOption> found = GutenbergSource.parse(body, "Alice's Adventures in Wonderland", "Lewis Carroll", 2026);
        assertThat(found).hasSize(1);
        FinderOption alice = found.get(0);
        assertThat(alice.kind()).isEqualTo(FinderOption.FREE);
        assertThat(alice.url()).isEqualTo("https://www.gutenberg.org/ebooks/11");
        assertThat(alice.downloadUrl()).isEqualTo("https://www.gutenberg.org/ebooks/11.epub3.images");
        assertThat(alice.authors()).isEqualTo("Lewis Carroll");
        assertThat(alice.note()).contains("India").contains("1898");

        JsonNode recent = json("""
                {'results':[{'id':5,'title':'Recent Book','copyright':false,
                  'authors':[{'name':'Writer, New','death_year':1990}],'formats':{}}]}""");
        assertThat(GutenbergSource.parse(recent, "Recent Book", null, 2026).get(0).note()).contains("US");
    }

    @Test
    void open_library_gives_public_scans_and_free_loans() {
        JsonNode body = json("""
                {'docs':[
                  {'key':'/works/OL1W','title':'Moby Dick','author_name':['Herman Melville'],'ebook_access':'public','ia':['mobydick00melv']},
                  {'key':'/works/OL2W','title':'Moby Dick','author_name':['Herman Melville'],'ebook_access':'borrowable','ia':['mobydick0000melv']},
                  {'key':'/works/OL3W','title':'Moby Dick','author_name':['Herman Melville'],'ebook_access':'no_ebook'}
                ]}""");
        List<FinderOption> found = OpenLibraryLending.parse(body, "Moby-Dick", "Herman Melville");
        assertThat(found).extracting(FinderOption::kind).containsExactly(FinderOption.FREE, FinderOption.BORROW);
        assertThat(found.get(0).url()).isEqualTo("https://archive.org/details/mobydick00melv");
        assertThat(found.get(1).url()).isEqualTo("https://openlibrary.org/works/OL2W");
    }

    @Test
    void google_play_gives_free_books_and_prices_from_its_api() {
        JsonNode body = json("""
                {'items':[
                  {'volumeInfo':{'title':'Persuasion','authors':['Jane Austen']},
                   'saleInfo':{'saleability':'FREE','buyLink':'http://play.google.com/store/books/details?id=a'}},
                  {'volumeInfo':{'title':'Persuasion','authors':['Jane Austen']},
                   'saleInfo':{'saleability':'FOR_SALE','retailPrice':{'amount':129.0,'currencyCode':'INR'},
                               'buyLink':'https://play.google.com/store/books/details?id=b'}},
                  {'volumeInfo':{'title':'Persuasion Study Guide','authors':['Someone']},
                   'saleInfo':{'saleability':'FOR_SALE','retailPrice':{'amount':9.0,'currencyCode':'INR'},'buyLink':'https://x'}}
                ]}""");
        List<FinderOption> found = GooglePlayOffers.parse(body, "Persuasion", "Jane Austen");
        assertThat(found).extracting(FinderOption::kind).containsExactly(FinderOption.FREE, FinderOption.BUY);
        assertThat(found.get(0).url()).isEqualTo("https://play.google.com/store/books/details?id=a");
        assertThat(found.get(1).price()).isEqualByComparingTo(new BigDecimal("129"));
        assertThat(found.get(1).currency()).isEqualTo("INR");
    }
}
