extends Control

## PikaPulse Godot 4 Desktop Widget Controller
## - Always-on-top, borderless, draggable anywhere on screen (remembers position)
## - Low-CPU background operation via Godot Low Processor Mode
## - Global OS key listener via UDP bridge (127.0.0.1:47821) + local Input fallback
## - Procedural AudioStreamGenerator tap sounds + modular animation state

const CONFIG_PATH := "user://widget_settings.cfg"
const UDP_PORT := 47821
const LEFT_HAND_CHARS := "qwertasdfgzxcvb12345`~!@#$%"

const THEMES := {
	"ramen_cream": {
		"name": "Ramen Cream",
		"surface": Color("#F2EADC"),
		"border": Color("#DED0BA"),
		"accent": Color("#EA580C"),
		"text": Color("#1C1917"),
		"muted": Color("#78716C"),
	},
	"midnight_slate": {
		"name": "Midnight Slate",
		"surface": Color("#27272A"),
		"border": Color("#3F3F46"),
		"accent": Color("#F59E0B"),
		"text": Color("#F4F4F5"),
		"muted": Color("#A1A1AA"),
	},
	"matcha_desk": {
		"name": "Matcha Desk",
		"surface": Color("#E2ECE2"),
		"border": Color("#C1D4C1"),
		"accent": Color("#15803D"),
		"text": Color("#142218"),
		"muted": Color("#576C5C"),
	},
	"sunset_warmth": {
		"name": "Sunset Warmth",
		"surface": Color("#FEEBD6"),
		"border": Color("#F5D0AC"),
		"accent": Color("#DC2626"),
		"text": Color("#291710"),
		"muted": Color("#88624E"),
	},
}

# Settings
var theme_key: String = "ramen_cream"
var sensitivity: float = 1.0
var sound_enabled: bool = false
var sound_profile: String = "mechanical"
var transparent_mode: bool = true
var always_on_top: bool = true

# Core Reactive Animation State (noodle-eating + bounce)
var cps: float = 0.0
var normalized_speed: float = 0.0
var energy: float = 0.0
var eat_energy: float = 0.0
var slurp_phase: float = 0.0
var chew_phase: float = 0.0
var squash: float = 0.0
var bounce_y: float = 0.0
var tilt_deg: float = 0.0
var last_key: String = "READY"
var _tap_timestamps: Array[float] = []
var _side_toggle: int = 1
var _active_until: float = 0.0

# Window dragging state
var _dragging: bool = false
var _drag_moved: bool = false
var _drag_mouse_start: Vector2i = Vector2i.ZERO
var _drag_win_start: Vector2i = Vector2i.ZERO

# Network & sidecar bridge
var _udp := PacketPeerUDP.new()
var _bridge_pid: int = -1
var _hook_ready: bool = false

# Procedural audio playback
var _audio_player: AudioStreamPlayer
var _audio_playback: AudioStreamGeneratorPlayback

# Scene nodes
@onready var card_panel: PanelContainer = $CardPanel
@onready var avatar_pivot: Node2D = $CardPanel/VBox/Stage/AvatarPivot
@onready var pikachu_sprite: Sprite2D = $CardPanel/VBox/Stage/AvatarPivot/PikachuSprite
@onready var halo_rect: ColorRect = $CardPanel/VBox/Stage/SpeedHalo
@onready var hud_box: HBoxContainer = $CardPanel/VBox/HudRow
@onready var speed_bar: ProgressBar = $CardPanel/VBox/HudRow/MetaCol/SpeedBar
@onready var status_label: Label = $CardPanel/VBox/HudRow/MetaCol/StatusLabel
@onready var context_menu: PopupMenu = $ContextMenu


var _settings_window: PikaSettingsWindow
var _settings_btn: Button


func _ready() -> void:
	focus_mode = Control.FOCUS_ALL
	grab_focus()
	_load_settings()
	_fit_avatar_to_stage()
	_configure_window()
	_setup_audio()
	_setup_hud_button()
	_setup_settings_window()
	_setup_context_menu()
	_apply_theme()
	_start_udp_listener()
	_launch_global_hook_bridge()

	# Start in low-CPU idle sleep until first keypress arrives
	OS.low_processor_usage_mode = true
	OS.low_processor_usage_mode_sleep_usec = 50000


func _fit_avatar_to_stage() -> void:
	if pikachu_sprite.texture == null:
		return
	var tex_size := pikachu_sprite.texture.get_size()
	if tex_size.x <= 0.0 or tex_size.y <= 0.0:
		return
	var scale_factor := minf(196.0 / tex_size.x, 168.0 / tex_size.y)
	pikachu_sprite.scale = Vector2(scale_factor, scale_factor)


func _exit_tree() -> void:
	_save_settings()
	_udp.close()
	if _bridge_pid > 0 and OS.is_process_running(_bridge_pid):
		OS.kill(_bridge_pid)


func _configure_window() -> void:
	get_viewport().gui_embed_subwindows = false
	var win := get_window()
	win.transparent = true
	win.transparent_bg = true
	win.borderless = true
	win.always_on_top = always_on_top
	DisplayServer.window_set_flag(DisplayServer.WINDOW_FLAG_TRANSPARENT, true)
	DisplayServer.window_set_flag(DisplayServer.WINDOW_FLAG_ALWAYS_ON_TOP, always_on_top)


func _setup_audio() -> void:
	_audio_player = AudioStreamPlayer.new()
	var gen := AudioStreamGenerator.new()
	gen.mix_rate = 44100.0
	gen.buffer_length = 0.08
	_audio_player.stream = gen
	add_child(_audio_player)
	_audio_player.play()
	_audio_playback = _audio_player.get_stream_playback()


func _setup_hud_button() -> void:
	_settings_btn = Button.new()
	_settings_btn.text = "Settings"
	_settings_btn.custom_minimum_size = Vector2(58, 24)
	_settings_btn.add_theme_font_size_override("font_size", 10)
	_settings_btn.pressed.connect(_open_settings_window)
	hud_box.add_child(_settings_btn)


func _setup_settings_window() -> void:
	_settings_window = PikaSettingsWindow.new()
	add_child(_settings_window)
	_settings_window.theme_selected.connect(func(key: String):
		theme_key = key
		_apply_theme()
		_save_settings()
	)
	_settings_window.sensitivity_changed.connect(func(val: float):
		sensitivity = val
		_wake_widget()
		_save_settings()
	)
	_settings_window.sound_toggled.connect(func(on: bool):
		sound_enabled = on
		context_menu.set_item_checked(context_menu.get_item_index(3), sound_enabled)
		_save_settings()
	)
	_settings_window.sound_profile_selected.connect(func(prof: String):
		sound_profile = prof
		_save_settings()
	)
	_settings_window.transparent_toggled.connect(func(on: bool):
		transparent_mode = on
		context_menu.set_item_checked(context_menu.get_item_index(2), transparent_mode)
		_apply_theme()
		_save_settings()
	)
	_settings_window.always_on_top_toggled.connect(func(on: bool):
		always_on_top = on
		context_menu.set_item_checked(context_menu.get_item_index(4), always_on_top)
		DisplayServer.window_set_flag(DisplayServer.WINDOW_FLAG_ALWAYS_ON_TOP, always_on_top)
		_save_settings()
	)
	_settings_window.startup_toggled.connect(func(on: bool):
		if StartupManager.set_startup_enabled(on):
			context_menu.set_item_checked(context_menu.get_item_index(5), on)
	)


func _open_settings_window() -> void:
	_settings_window.sync_from_state(
		theme_key,
		sensitivity,
		sound_enabled,
		sound_profile,
		transparent_mode,
		always_on_top,
		StartupManager.is_startup_enabled()
	)
	_settings_window.open_near(DisplayServer.window_get_position())


func _setup_context_menu() -> void:
	context_menu.clear()
	context_menu.add_item("Settings...", 0)
	context_menu.add_separator()
	context_menu.add_item("Cycle Theme", 1)
	context_menu.add_check_item("Transparent Mode (No Card)", 2)
	context_menu.add_check_item("Typing Sound Effects", 3)
	context_menu.add_check_item("Always on Top", 4)
	context_menu.add_check_item("Launch at System Startup", 5)
	context_menu.add_separator()
	context_menu.add_item("Quit PikaPulse", 99)

	context_menu.set_item_checked(context_menu.get_item_index(2), transparent_mode)
	context_menu.set_item_checked(context_menu.get_item_index(3), sound_enabled)
	context_menu.set_item_checked(context_menu.get_item_index(4), always_on_top)
	context_menu.set_item_checked(context_menu.get_item_index(5), StartupManager.is_startup_enabled())
	context_menu.id_pressed.connect(_on_menu_item_pressed)


func _on_menu_item_pressed(id: int) -> void:
	match id:
		0:
			_open_settings_window()
			return
		1:
			var keys := THEMES.keys()
			var idx := (keys.find(theme_key) + 1) % keys.size()
			theme_key = keys[idx]
			_apply_theme()
		2:
			transparent_mode = not transparent_mode
			context_menu.set_item_checked(context_menu.get_item_index(2), transparent_mode)
			_apply_theme()
		3:
			sound_enabled = not sound_enabled
			context_menu.set_item_checked(context_menu.get_item_index(3), sound_enabled)
		4:
			always_on_top = not always_on_top
			context_menu.set_item_checked(context_menu.get_item_index(4), always_on_top)
			DisplayServer.window_set_flag(DisplayServer.WINDOW_FLAG_ALWAYS_ON_TOP, always_on_top)
		5:
			var next_state := not StartupManager.is_startup_enabled()
			var ok := StartupManager.set_startup_enabled(next_state)
			if ok:
				context_menu.set_item_checked(context_menu.get_item_index(5), next_state)
		99:
			get_tree().quit()
	if _settings_window.visible:
		_settings_window.sync_from_state(
			theme_key, sensitivity, sound_enabled, sound_profile,
			transparent_mode, always_on_top, StartupManager.is_startup_enabled()
		)
	_save_settings()


func _apply_theme() -> void:
	var t: Dictionary = THEMES.get(theme_key, THEMES["ramen_cream"])
	var style := StyleBoxFlat.new()
	if transparent_mode:
		style.bg_color = Color(0, 0, 0, 0)
		style.border_width_left = 0
		style.border_width_top = 0
		style.border_width_right = 0
		style.border_width_bottom = 0
		hud_box.visible = false
		halo_rect.visible = false
	else:
		style.bg_color = t["surface"]
		style.border_color = t["border"]
		style.set_border_width_all(2)
		style.set_corner_radius_all(18)
		hud_box.visible = true
		halo_rect.visible = true

	card_panel.add_theme_stylebox_override("panel", style)
	status_label.add_theme_color_override("font_color", t["muted"])

	if _settings_btn != null:
		var btn_sb := StyleBoxFlat.new()
		btn_sb.bg_color = t["surface"].darkened(0.06) if not transparent_mode else Color(0, 0, 0, 0.4)
		btn_sb.border_color = t["border"]
		btn_sb.set_border_width_all(1)
		btn_sb.set_corner_radius_all(6)
		_settings_btn.add_theme_stylebox_override("normal", btn_sb)
		_settings_btn.add_theme_color_override("font_color", t["text"])

	var fill_sb := StyleBoxFlat.new()
	fill_sb.bg_color = t["accent"]
	fill_sb.set_corner_radius_all(3)
	speed_bar.add_theme_stylebox_override("fill", fill_sb)

	var bg_sb := StyleBoxFlat.new()
	bg_sb.bg_color = t["border"]
	bg_sb.set_corner_radius_all(3)
	speed_bar.add_theme_stylebox_override("background", bg_sb)

	halo_rect.color = t["accent"]


func _start_udp_listener() -> void:
	var err := _udp.bind(UDP_PORT, "127.0.0.1")
	if err != OK:
		push_warning("PikaPulse: UDP port %d unavailable (%s); local focus mode only." % [UDP_PORT, err])


func _resolve_hook_file(filename: String) -> String:
	var res_path := ProjectSettings.globalize_path("res://hook/" + filename)
	if FileAccess.file_exists(res_path):
		return res_path
	var exe_path := OS.get_executable_path().get_base_dir() + "/hook/" + filename
	if FileAccess.file_exists(exe_path):
		return exe_path
	return ""


func _launch_global_hook_bridge() -> void:
	var parent_pid := str(OS.get_process_id())
	var os_name := OS.get_name()

	if os_name == "Windows":
		# Zero-install native Windows WH_KEYBOARD_LL hook (built-in PowerShell + .NET)
		var ps_path := _resolve_hook_file("win_key_hook.ps1").replace("/", "\\")
		if ps_path != "":
			_bridge_pid = OS.create_process("powershell.exe", [
				"-NoProfile",
				"-ExecutionPolicy", "Bypass",
				"-WindowStyle", "Hidden",
				"-File", ps_path,
				"-ParentPid", parent_pid
			])
			if _bridge_pid > 0:
				return

	elif os_name == "macOS":
		var swift_path := _resolve_hook_file("mac_key_hook.swift")
		if swift_path != "" and FileAccess.file_exists("/usr/bin/swift"):
			_bridge_pid = OS.create_process("/usr/bin/swift", [swift_path, "--parent-pid", parent_pid])
			if _bridge_pid > 0:
				return

	# Cross-platform fallback if Python + pynput is available
	var py_path := _resolve_hook_file("global_key_bridge.py")
	if py_path == "":
		return
	var python_cmd := "pythonw" if os_name == "Windows" else "python3"
	_bridge_pid = OS.create_process(python_cmd, [py_path, "--parent-pid", parent_pid])
	if _bridge_pid <= 0 and os_name == "Windows":
		_bridge_pid = OS.create_process("python", [py_path, "--parent-pid", parent_pid])


func _input(event: InputEvent) -> void:
	# Drag anywhere + click tap + right-click menu + scroll sensitivity
	if event is InputEventMouseButton:
		var mb := event as InputEventMouseButton
		if mb.button_index == MOUSE_BUTTON_LEFT:
			if mb.pressed:
				if _settings_btn != null and hud_box.visible and _settings_btn.get_global_rect().has_point(mb.position):
					return
				grab_focus()
				_dragging = true
				_drag_moved = false
				_drag_mouse_start = DisplayServer.mouse_get_position()
				_drag_win_start = DisplayServer.window_get_position()
			else:
				if _dragging:
					_dragging = false
					if _drag_moved:
						_save_settings()
					else:
						# Quick click animates Pikachu silently (no click sound)
						_register_tap("CLICK", false)
		elif mb.button_index == MOUSE_BUTTON_RIGHT and mb.pressed:
			context_menu.position = DisplayServer.mouse_get_position()
			context_menu.popup()
		elif mb.pressed and mb.button_index == MOUSE_BUTTON_WHEEL_UP:
			sensitivity = clampf(sensitivity + 0.1, 0.2, 2.5)
			_wake_widget()
			_save_settings()
		elif mb.pressed and mb.button_index == MOUSE_BUTTON_WHEEL_DOWN:
			sensitivity = clampf(sensitivity - 0.1, 0.2, 2.5)
			_wake_widget()
			_save_settings()

	elif event is InputEventMouseMotion and _dragging:
		var delta := DisplayServer.mouse_get_position() - _drag_mouse_start
		if delta.length_squared() > 9:
			_drag_moved = true
		DisplayServer.window_set_position(_drag_win_start + delta)

	elif event is InputEventKey:
		var k := event as InputEventKey
		if k.pressed and not k.echo:
			var label := OS.get_keycode_string(k.keycode)
			_register_tap(label, true)


func _process(delta: float) -> void:
	# Drain all pending global keypresses from UDP bridge
	while _udp.get_available_packet_count() > 0:
		var pkt := _udp.get_packet().get_string_from_utf8()
		var parsed: Variant = JSON.parse_string(pkt)
		if parsed is Dictionary:
			if parsed.has("ready"):
				_hook_ready = true
			elif parsed.has("key"):
				_register_tap(str(parsed.get("key", "KEY")), true)

	var now := Time.get_ticks_msec() / 1000.0
	_prune_taps(now)

	var is_idle := now > _active_until
	if is_idle and not _settings_window.visible:
		# Lightweight background idle polling (~20 Hz, <0.5% CPU)
		OS.low_processor_usage_mode_sleep_usec = 50000
	else:
		OS.low_processor_usage_mode_sleep_usec = 4000

	cps = float(_tap_timestamps.size())
	normalized_speed = clampf((cps * sensitivity) / 10.0, 0.0, 1.0)

	var decay := exp(-13.0 * delta)
	var slow_decay := exp(-5.0 * delta)
	var eat_decay := exp(-3.8 * delta)
	squash *= decay
	bounce_y *= decay
	tilt_deg *= decay
	energy *= slow_decay
	eat_energy *= eat_decay

	if eat_energy > 0.01:
		slurp_phase += delta * (4.2 + eat_energy * 8.5)
		chew_phase += delta * (12.0 + eat_energy * 10.0)

	if absf(squash) < 0.001:
		squash = 0.0
	if absf(bounce_y) < 0.05:
		bounce_y = 0.0
	if absf(tilt_deg) < 0.05:
		tilt_deg = 0.0
	if energy < 0.005:
		energy = 0.0
	if eat_energy < 0.005:
		eat_energy = 0.0

	# Apply core transforms + noodle-eating shader uniforms
	var scale_x := 1.0 + squash * 0.65
	var scale_y := maxf(0.75, 1.0 - squash)
	avatar_pivot.scale = Vector2(scale_x, scale_y)
	avatar_pivot.rotation_degrees = tilt_deg
	avatar_pivot.position = Vector2(115.0, 102.0 - bounce_y + squash * 16.0)

	var mat := pikachu_sprite.material as ShaderMaterial
	if mat != null:
		mat.set_shader_parameter("eat_energy", eat_energy)
		mat.set_shader_parameter("slurp_phase", slurp_phase)
		mat.set_shader_parameter("chew_phase", chew_phase)

	halo_rect.modulate.a = clampf(energy * 0.25, 0.0, 0.25)
	speed_bar.value = normalized_speed * 100.0
	var mode_tag := "GLOBAL" if _hook_ready else "FOCUS"
	status_label.text = ("IDLE · %s" % mode_tag) if is_idle else ("%d CPS · %s" % [int(cps), last_key])


func _wake_widget() -> void:
	_active_until = (Time.get_ticks_msec() / 1000.0) + 1.6
	OS.low_processor_usage_mode_sleep_usec = 4000


func _register_tap(key_label: String, play_sfx: bool = true) -> void:
	var now := Time.get_ticks_msec() / 1000.0
	_tap_timestamps.append(now)
	_prune_taps(now)

	var gain := clampf(sensitivity, 0.2, 2.5)
	var side := 1
	if key_label.length() == 1:
		side = -1 if LEFT_HAND_CHARS.contains(key_label.to_lower()) else 1
	else:
		_side_toggle *= -1
		side = _side_toggle

	last_key = key_label.to_upper()
	energy = minf(1.0, energy + 0.35 * gain)
	eat_energy = minf(1.0, eat_energy + 0.55 * gain)
	slurp_phase += 0.38 * gain
	squash = minf(0.24, 0.11 * gain)
	bounce_y = minf(18.0, 9.0 * gain)
	tilt_deg = float(side) * minf(9.5, 4.5 * gain)

	_wake_widget()
	if sound_enabled and play_sfx:
		_play_synthesized_tap()


func _prune_taps(now: float) -> void:
	var cutoff := now - 1.0
	while _tap_timestamps.size() > 0 and _tap_timestamps[0] < cutoff:
		_tap_timestamps.pop_front()


func _play_synthesized_tap() -> void:
	if _audio_playback == null:
		return
	var mix_rate := 44100.0
	var duration := 0.032
	var frames := int(mix_rate * duration)
	var avail := _audio_playback.get_frames_available()
	var count := mini(frames, avail)
	for i in range(count):
		var t := float(i) / mix_rate
		var sample := 0.0
		if sound_profile == "soft_pop":
			var freq := 420.0 + (t / duration) * 320.0
			var env := sin(PI * (t / duration)) * exp(-t * 60.0)
			sample = sin(TAU * freq * t) * env * 0.35
		elif sound_profile == "retro_chime":
			var env := exp(-t * 95.0)
			sample = (sin(TAU * 880.0 * t) * 0.6 + sin(TAU * 1320.0 * t) * 0.4) * env * 0.25
		else:
			var env := exp(-t * 170.0)
			var click := sin(TAU * 1650.0 * t) * 0.45
			var thock := sin(TAU * 240.0 * t) * 0.55
			sample = (click + thock) * env * 0.38
		_audio_playback.push_frame(Vector2(sample, sample))


func _save_settings() -> void:
	var cfg := ConfigFile.new()
	cfg.set_value("widget", "theme", theme_key)
	cfg.set_value("widget", "sensitivity", sensitivity)
	cfg.set_value("widget", "sound_enabled", sound_enabled)
	cfg.set_value("widget", "sound_profile", sound_profile)
	cfg.set_value("widget", "transparent_mode", transparent_mode)
	cfg.set_value("widget", "always_on_top", always_on_top)
	cfg.set_value("window", "position", DisplayServer.window_get_position())
	cfg.save(CONFIG_PATH)


func _load_settings() -> void:
	var cfg := ConfigFile.new()
	var loaded := cfg.load(CONFIG_PATH) == OK
	if not loaded:
		var local_cfg := OS.get_executable_path().get_base_dir() + "/widget_settings.cfg"
		if FileAccess.file_exists(local_cfg):
			loaded = cfg.load(local_cfg) == OK
		elif FileAccess.file_exists("res://widget_settings.cfg"):
			loaded = cfg.load("res://widget_settings.cfg") == OK
		if loaded and bool(cfg.get_value("widget", "launch_at_startup", false)):
			StartupManager.set_startup_enabled(true)
	if not loaded:
		return
	theme_key = str(cfg.get_value("widget", "theme", "ramen_cream"))
	sensitivity = float(cfg.get_value("widget", "sensitivity", 1.0))
	sound_enabled = bool(cfg.get_value("widget", "sound_enabled", false))
	sound_profile = str(cfg.get_value("widget", "sound_profile", "mechanical"))
	transparent_mode = bool(cfg.get_value("widget", "transparent_mode", true))
	always_on_top = bool(cfg.get_value("widget", "always_on_top", true))
	var saved_pos: Variant = cfg.get_value("window", "position", null)
	if saved_pos is Vector2i:
		DisplayServer.window_set_position(saved_pos)
