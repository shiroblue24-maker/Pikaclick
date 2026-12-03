shader_type canvas_item;

// Keys out the white studio background AND animates Pikachu slurping the ramen noodles.
uniform float threshold : hint_range(0.80, 0.99) = 0.94;
uniform float softness : hint_range(0.01, 0.15) = 0.05;

uniform float eat_energy : hint_range(0.0, 1.0) = 0.0;
uniform float slurp_phase = 0.0;
uniform float chew_phase = 0.0;

vec4 sample_keyed(sampler2D tex, vec2 uv_coord) {
	vec4 c = texture(tex, clamp(uv_coord, vec2(0.0), vec2(1.0)));
	float min_rgb = min(c.r, min(c.g, c.b));
	float alpha_mask = 1.0 - smoothstep(threshold - softness, threshold, min_rgb);
	return vec4(c.rgb, c.a * alpha_mask);
}

void fragment() {
	vec2 uv = UV;

	// Region masks calibrated to pikachu_ramen.png (1199x849)
	float noodle_x = smoothstep(0.324, 0.338, uv.x) * (1.0 - smoothstep(0.398, 0.412, uv.x));
	float noodle_y = smoothstep(0.388, 0.405, uv.y) * (1.0 - smoothstep(0.568, 0.592, uv.y));
	float noodle_mask = noodle_x * noodle_y;

	// Chopsticks & paw hold zone (sits in front of noodles, bobs while eating)
	float chop_x = smoothstep(0.160, 0.175, uv.x) * (1.0 - smoothstep(0.352, 0.372, uv.x));
	float chop_y = smoothstep(0.456, 0.468, uv.y) * (1.0 - smoothstep(0.518, 0.534, uv.y));
	float chop_mask = chop_x * chop_y;

	float active_noodle = noodle_mask * (1.0 - chop_mask);

	// 1. Chopstick & paw gentle lift/bob while slurping
	float chop_bob = sin(chew_phase) * 0.0085 * eat_energy;
	uv.y += chop_bob * chop_mask;

	// 2. Mouth & cheek puff motion
	float mouth_dist = distance(uv, vec2(0.365, 0.392));
	float mouth_mask = 1.0 - smoothstep(0.015, 0.065, mouth_dist);
	uv.y += sin(chew_phase * 2.0) * 0.006 * eat_energy * mouth_mask;

	vec4 final_col;

	if (active_noodle > 0.01 && eat_energy > 0.005) {
		// Horizontal slurp wave wiggle along the noodle strands
		float wiggle = sin(uv.y * 72.0 - slurp_phase * 2.5) * 0.0075 * eat_energy;
		float u_wiggled = uv.x + wiggle * active_noodle;

		// Seamless dual-phase upward scroll inside the noodle band [0.415 .. 0.545]
		float band_start = 0.415;
		float band_len = 0.130;
		float norm_v = clamp((uv.y - band_start) / band_len, 0.0, 1.0);

		float p1 = fract(norm_v + fract(slurp_phase * 0.35));
		float p2 = fract(norm_v + fract(slurp_phase * 0.35 + 0.5));
		float w1 = 1.0 - abs(2.0 * p1 - 1.0);
		float w2 = 1.0 - abs(2.0 * p2 - 1.0);
		float w_sum = max(0.001, w1 + w2);

		vec4 s1 = sample_keyed(TEXTURE, vec2(u_wiggled, band_start + p1 * band_len));
		vec4 s2 = sample_keyed(TEXTURE, vec2(u_wiggled, band_start + p2 * band_len));
		vec4 noodle_col = (s1 * w1 + s2 * w2) / w_sum;

		vec4 base_col = sample_keyed(TEXTURE, uv);
		final_col = mix(base_col, noodle_col, active_noodle * min(1.0, eat_energy * 2.5));
	} else {
		final_col = sample_keyed(TEXTURE, uv);
	}

	// 3. Subtle rosy cheek warmth boost when eating rapidly
	float left_cheek = 1.0 - smoothstep(0.02, 0.06, distance(uv, vec2(0.235, 0.455)));
	float right_cheek = 1.0 - smoothstep(0.02, 0.065, distance(uv, vec2(0.630, 0.465)));
	float cheek_glow = (left_cheek + right_cheek) * eat_energy * 0.12;
	final_col.rgb = clamp(final_col.rgb + vec3(cheek_glow, -cheek_glow * 0.25, -cheek_glow * 0.35), 0.0, 1.0);

	COLOR = final_col;
}
