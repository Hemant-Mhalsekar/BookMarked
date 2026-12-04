package com.bookmarked.seed;

import com.bookmarked.order.CancellationService;
import com.bookmarked.user.AccountType;
import com.bookmarked.user.Role;
import com.bookmarked.user.RoleRepository;
import com.bookmarked.user.User;
import com.bookmarked.user.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.List;

/**
 * The two shared demo logins behind "Try the demo" on the login page: a reader who can shop
 * (payments are in test mode) and a read-only admin who can look around the admin panel
 * without seeing any customer's details. Their logins are public, so they can't be changed,
 * locked, signed out or deleted (see is_demo), and nobody is ever emailed (example.com).
 * Every evening the reader's open orders are cancelled (stock goes back), Your Stack is
 * emptied and its address book reset, so the next visitor finds it tidy.
 */
@Component
@Order(30)
@ConditionalOnProperty(name = "app.seed.demo-accounts", havingValue = "true")
public class DemoAccounts implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DemoAccounts.class);

    public static final String READER_EMAIL = "demo.reader@example.com";
    public static final String ADMIN_EMAIL = "demo.admin@example.com";

    private final UserRepository users;
    private final RoleRepository roles;
    private final PasswordEncoder passwords;
    private final JdbcTemplate jdbc;
    private final CancellationService cancellations;
    private final TransactionTemplate tx;
    private final Clock clock;
    private final String readerPassword;
    private final String adminPassword;

    public DemoAccounts(UserRepository users, RoleRepository roles, PasswordEncoder passwords, JdbcTemplate jdbc,
                        CancellationService cancellations, TransactionTemplate tx, Clock clock,
                        @Value("${app.seed.demo-reader-password:DemoReader@2026}") String readerPassword,
                        @Value("${app.seed.demo-admin-password:DemoAdmin@2026}") String adminPassword) {
        this.users = users;
        this.roles = roles;
        this.passwords = passwords;
        this.jdbc = jdbc;
        this.cancellations = cancellations;
        this.tx = tx;
        this.clock = clock;
        this.readerPassword = readerPassword;
        this.adminPassword = adminPassword;
    }

    @Override
    public void run(String... args) {
        tx.executeWithoutResult(s -> {
            User reader = ensure(READER_EMAIL, "Demo Reader", "9000000098", readerPassword, AccountType.CUSTOMER, Role.CUSTOMER);
            ensure(ADMIN_EMAIL, "Demo Admin", "9000000099", adminPassword, AccountType.STAFF, Role.DEMO_ADMIN);
            if (reader != null) {
                resetAddresses(reader.getId());
            }
        });
    }

    /** Creates the account, or puts it back the way the demo needs it. */
    private User ensure(String email, String name, String phone, String password, AccountType type, String role) {
        User u = users.findByEmail(email).orElse(null);
        if (u == null) {
            String free = freePhone(phone);
            if (free == null) {
                log.warn("No free phone number for the demo account {}", email);
                return null;
            }
            u = new User();
            u.setEmail(email);
            u.setPhone(free);
        }
        u.setFullName(name);
        u.setAccountType(type);
        u.setRole(roles.findByName(role).orElseThrow());
        u.setEmailVerified(true);
        u.setEnabled(true);
        u.setDemo(true);
        u.setFailedLoginAttempts(0);
        u.setLockedUntil(null);
        if (u.getPasswordHash() == null || !passwords.matches(password, u.getPasswordHash())) {
            u.setPasswordHash(passwords.encode(password));
        }
        return users.save(u);
    }

    private String freePhone(String preferred) {
        long start = Long.parseLong(preferred);
        for (long n = start; n > start - 50; n--) {
            if (!users.existsByPhone(String.valueOf(n))) {
                return String.valueOf(n);
            }
        }
        return null;
    }

    private void resetAddresses(long userId) {
        jdbc.update("delete from addresses where user_id = ?", userId);
        jdbc.update("""
                insert into addresses (user_id, full_name, phone, line1, line2, city, state, pincode, type, is_default, created_at)
                values (?, 'Demo Reader', '9000000098', '12 Lantern Lane', 'Near the old library', 'Bengaluru', 'Karnataka',
                        '560001', 'HOME', true, ?)
                """, userId, Timestamp.from(clock.instant()));
    }

    /** 23:15 India time, while the free server is still kept awake. */
    @Scheduled(cron = "0 15 23 * * *", zone = "Asia/Kolkata")
    public void nightlyTidy() {
        users.findByEmail(READER_EMAIL).filter(User::isDemo).ifPresent(reader -> {
            List<Long> open = jdbc.queryForList("""
                    select distinct o.id from orders o join order_items oi on oi.order_id = o.id
                    where o.user_id = ? and o.status = 'CONFIRMED' and oi.fulfillment_status in ('PLACED', 'PROCESSING')
                    """, Long.class, reader.getId());
            for (Long orderId : open) {
                try {
                    cancellations.cancel(orderId, null, "Demo orders are cleared every evening", null);
                } catch (RuntimeException e) {
                    log.warn("Couldn't clear demo order {}: {}", orderId, e.getMessage());
                }
            }
            tx.executeWithoutResult(s -> {
                jdbc.update("delete ci from cart_items ci join carts c on c.id = ci.cart_id where c.user_id = ?", reader.getId());
                resetAddresses(reader.getId());
            });
            log.info("Demo reader tidied: {} order(s) cleared", open.size());
        });
    }
}
