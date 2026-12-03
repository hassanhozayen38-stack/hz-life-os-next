package io.github.hassanhozayen38_stack.hzlifeos;

import java.util.Locale;

/** Device-local countdown. Times are in wall-clock milliseconds to survive process restarts. */
record FocusClock(String token, String mode, int seconds, long deadline, int round,
                  int focusMinutes, int shortMinutes, int longMinutes, int roundsBeforeLong,
                  boolean autoStart, boolean notification) {
    int fullSeconds() {
        return 60 * switch (mode) {
            case "short_break" -> shortMinutes;
            case "long_break" -> longMinutes;
            default -> focusMinutes;
        };
    }

    int remaining(long now) {
        return deadline == 0 ? seconds : (int) Math.max(0, (deadline - now + 999) / 1000);
    }

    String remainingText(long now) {
        int remaining = remaining(now);
        return String.format(Locale.ROOT, "%02d:%02d", remaining / 60, remaining % 60);
    }

    int accent() {
        return switch (mode) {
            case "short_break" -> 0xff10b981;
            case "long_break" -> 0xff0ea5e9;
            default -> 0xfff59e0b;
        };
    }

    String label() {
        return switch (mode) {
            case "short_break" -> "راحة قصيرة";
            case "long_break" -> "راحة طويلة";
            default -> "جلسة تركيز";
        };
    }

    FocusClock perform(String command, long now, String nextToken) {
        return switch (command) {
            case "focus-start" -> deadline == 0
                ? show(nextToken, mode, seconds > 0 ? seconds : fullSeconds(), now, round, true) : this;
            case "focus-pause" -> deadline > now
                ? show(nextToken, mode, remaining(now), 0, round, true) : this;
            case "focus-reset" -> show(nextToken, mode, fullSeconds(), 0, round, false);
            case "focus-skip", "focus-end" -> {
                boolean elapsed = command.equals("focus-end");
                if (elapsed && (deadline == 0 || deadline > now)) yield this;
                boolean focus = mode.equals("focus");
                boolean longBreak = round % Math.max(1, roundsBeforeLong) == 0;
                String phase = focus ? (longBreak ? "long_break" : "short_break") : "focus";
                int minutes = focus ? (longBreak ? longMinutes : shortMinutes) : focusMinutes;
                yield show(nextToken, phase, minutes * 60, elapsed && autoStart ? now : 0,
                    focus ? round : round + 1, true);
            }
            default -> this;
        };
    }

    private FocusClock show(String token, String mode, int seconds, long start, int round, boolean notification) {
        return new FocusClock(token, mode, seconds, start == 0 ? 0 : start + seconds * 1000L, round,
            focusMinutes, shortMinutes, longMinutes, roundsBeforeLong, autoStart, notification);
    }
}
