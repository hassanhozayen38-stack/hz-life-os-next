package io.github.hassanhozayen38_stack.hzlifeos;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.RadialGradient;
import android.graphics.Shader;
import android.graphics.drawable.GradientDrawable;

final class WidgetGlass {
    static final int BRAND_BLUE = 0xff38bdf8;
    private static final int BRAND_VIOLET = 0xff8b5cf6;

    private static int[] brand(boolean light) {
        return light ? new int[]{0xe7eef9ff, 0xe4dee8ff, 0xe8eee6fe}
            : new int[]{0xd9182c4e, 0xe1172554, 0xe5311d59};
    }
    static int mix(int base, int tint, float amount) {
        return Color.rgb(Math.round(Color.red(base) * (1 - amount) + Color.red(tint) * amount),
            Math.round(Color.green(base) * (1 - amount) + Color.green(tint) * amount),
            Math.round(Color.blue(base) * (1 - amount) + Color.blue(tint) * amount));
    }

    static int alpha(int color, int alpha) { return (color & 0x00ffffff) | (alpha << 24); }

    private static int[] palette(int tint, boolean light, boolean row) {
        int top = light ? mix(0xfffafbff, tint, row ? .24f : .16f) : mix(0xff172238, tint, row ? .26f : .33f);
        int mid = light ? mix(0xfff0f4fb, tint, .12f) : mix(0xff101928, tint, row ? .12f : .22f);
        int bottom = light ? mix(0xffffffff, tint, .05f) : mix(0xff0b111f, tint, .11f);
        return new int[]{alpha(top, light ? 226 : 218), alpha(mid, row ? 209 : 232), alpha(bottom, row ? 219 : 241)};
    }

    static Bitmap card(int tint, boolean light, int widthDp, int heightDp, float radiusDp, boolean row) {
        widthDp = Math.max(32, widthDp);
        heightDp = Math.max(18, heightDp);
        float scale = Math.min(1.0f, 185f / Math.max(widthDp, heightDp));
        int width = Math.max(32, Math.round(widthDp * scale));
        int height = Math.max(18, Math.round(heightDp * scale));
        float radius = Math.min(radiusDp * scale, height / 2f - 1);
        var bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
        var canvas = new Canvas(bitmap);
        var paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        var bounds = new RectF(.7f, .7f, width - .7f, height - .7f);
        paint.setShader(new LinearGradient(width * .12f, 0, width * .9f, height,
            (tint == BRAND_BLUE && !row ? brand(light) : palette(tint, light, row)), new float[]{0, .52f, 1}, Shader.TileMode.CLAMP));
        canvas.drawRoundRect(bounds, radius, radius, paint);
        if (tint == BRAND_BLUE && !row) {
            paint.setShader(new RadialGradient(width * .19f, height * .13f, Math.max(width, height) * .79f,
                alpha(BRAND_BLUE, light ? 47 : 58), Color.TRANSPARENT, Shader.TileMode.CLAMP));
            canvas.drawRoundRect(bounds, radius, radius, paint);
            paint.setShader(new RadialGradient(width * .92f, height * .93f, Math.max(width, height) * .62f,
                alpha(BRAND_VIOLET, light ? 44 : 65), Color.TRANSPARENT, Shader.TileMode.CLAMP));
            canvas.drawRoundRect(bounds, radius, radius, paint);
        }
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(1.2f);
        paint.setShader(new LinearGradient(0, 0, width, height,
            light ? 0xaaffffff : alpha(mix(0xffdfedff, tint, .22f), 112),
            alpha(mix(0xff6a7890, tint, .15f), 58), Shader.TileMode.CLAMP));
        canvas.drawRoundRect(bounds, radius, radius, paint);
        return bitmap;
    }

    static GradientDrawable panel(int tint, boolean light, int radius, int stroke) {
        return rounded(tint == BRAND_BLUE ? brand(light) : palette(tint, light, false), radius, stroke,
            light ? 0xbaffffff : alpha(mix(0xffbac9ea, tint, .2f), 106));
    }

    static GradientDrawable rounded(int[] colors, int radius, int stroke, int strokeColor) {
        var background = new GradientDrawable(GradientDrawable.Orientation.TR_BL, colors);
        background.setCornerRadius(radius);
        if (stroke != 0) background.setStroke(stroke, strokeColor);
        return background;
    }
}
