class_name PikaSettingsWindow
extends Window

## Floating Settings UI Window for PikaPulse Godot 4 Widget.
## Syncs live with widget_controller.gd and saves immediately.

signal theme_selected(theme_key: String)
signal sensitivity_changed(value: float)
signal sound_toggled(enabled: bool)
signal sound_profile_selected(profile: String)
signal transparent_toggled(enabled: bool)
signal always_on_top_toggled(enabled: bool)
signal startup_toggled(enabled: bool)

const THEME_KEYS := ["ramen_cream", "midnight_slate", "matcha_desk", "sunset_warmth"]
const THEME_NAMES := ["Ramen Cream", "Midnight Slate", "Matcha Desk", "Sunset Warmth"]
const PROFILE_KEYS := ["mechanical", "soft_pop", "retro_chime"]
const PROFILE_NAMES := ["Mechanical Click", "Soft Pop", "Retro Chime"]

var _theme_opt: OptionButton
var _sens_slider: HSlider
var _sens_val_lbl: Label
var _sound_chk: CheckButton
var _profile_opt: OptionButton
var _transparent_chk: CheckButton
var _top_chk: CheckButton
var _startup_chk: CheckButton


func _init() -> void:
	title = "PikaPulse Settings"
	size = Vector2i(340, 420)
	unresizable = true
	always_on_top = true
	visible = false
	close_requested.connect(func(): visible = false)


func _ready() -> void:
	var bg := PanelContainer.new()
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color("#FAF9F6")
	sb.set_content_margin_all(18)
	bg.add_theme_stylebox_override("panel", sb)
	add_child(bg)

	var vbox := VBoxContainer.new()
	vbox.add_theme_constant_override("separation", 12)
	bg.add_child(vbox)

	# Header
	var header := Label.new()
	header.text = "Widget Settings"
	header.add_theme_font_size_override("font_size", 17)
	header.add_theme_color_override("font_color", Color("#1C1917"))
	vbox.add_child(header)

	vbox.add_child(_make_divider())

	# 1. Theme Picker
	vbox.add_child(_make_label("Theme Preset"))
	_theme_opt = OptionButton.new()
	for n in THEME_NAMES:
		_theme_opt.add_item(n)
	_theme_opt.item_selected.connect(func(idx: int):
		if idx >= 0 and idx < THEME_KEYS.size():
			theme_selected.emit(THEME_KEYS[idx])
	)
	vbox.add_child(_theme_opt)

	# 2. Sensitivity Slider
	var sens_row := HBoxContainer.new()
	sens_row.add_child(_make_label("Typing Sensitivity"))
	var spacer := Control.new()
	spacer.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	sens_row.add_child(spacer)
	_sens_val_lbl = Label.new()
	_sens_val_lbl.text = "1.0x"
	_sens_val_lbl.add_theme_font_size_override("font_size", 13)
	_sens_val_lbl.add_theme_color_override("font_color", Color("#EA580C"))
	sens_row.add_child(_sens_val_lbl)
	vbox.add_child(sens_row)

	_sens_slider = HSlider.new()
	_sens_slider.min_value = 0.2
	_sens_slider.max_value = 2.5
	_sens_slider.step = 0.1
	_sens_slider.value = 1.0
	_sens_slider.value_changed.connect(func(val: float):
		_sens_val_lbl.text = "%.1fx" % val
		sensitivity_changed.emit(val)
	)
	vbox.add_child(_sens_slider)

	vbox.add_child(_make_divider())

	# 3. Sound Effects & Profile
	_sound_chk = _make_toggle("Typing Sound Effects")
	_sound_chk.toggled.connect(func(on: bool):
		_profile_opt.disabled = not on
		sound_toggled.emit(on)
	)
	vbox.add_child(_sound_chk)

	_profile_opt = OptionButton.new()
	for p in PROFILE_NAMES:
		_profile_opt.add_item(p)
	_profile_opt.item_selected.connect(func(idx: int):
		if idx >= 0 and idx < PROFILE_KEYS.size():
			sound_profile_selected.emit(PROFILE_KEYS[idx])
	)
	vbox.add_child(_profile_opt)

	vbox.add_child(_make_divider())

	# 4. Window & Startup Toggles
	_transparent_chk = _make_toggle("Transparent Mode (No Card)")
	_transparent_chk.toggled.connect(func(on: bool): transparent_toggled.emit(on))
	vbox.add_child(_transparent_chk)

	_top_chk = _make_toggle("Always on Top")
	_top_chk.toggled.connect(func(on: bool): always_on_top_toggled.emit(on))
	vbox.add_child(_top_chk)

	_startup_chk = _make_toggle("Launch at System Startup")
	_startup_chk.toggled.connect(func(on: bool): startup_toggled.emit(on))
	vbox.add_child(_startup_chk)

	var push := Control.new()
	push.size_flags_vertical = Control.SIZE_EXPAND_FILL
	vbox.add_child(push)

	var close_btn := Button.new()
	close_btn.text = "Done"
	close_btn.custom_minimum_size = Vector2(0, 36)
	var btn_sb := StyleBoxFlat.new()
	btn_sb.bg_color = Color("#1C1917")
	btn_sb.set_corner_radius_all(8)
	close_btn.add_theme_stylebox_override("normal", btn_sb)
	var btn_hover := btn_sb.duplicate() as StyleBoxFlat
	btn_hover.bg_color = Color("#292524")
	close_btn.add_theme_stylebox_override("hover", btn_hover)
	close_btn.add_theme_color_override("font_color", Color("#FFFFFF"))
	close_btn.add_theme_color_override("font_hover_color", Color("#FFFFFF"))
	close_btn.pressed.connect(func(): visible = false)
	vbox.add_child(close_btn)


func sync_from_state(
	theme_key: String,
	sensitivity: float,
	sound_enabled: bool,
	sound_profile: String,
	transparent_mode: bool,
	always_on_top: bool,
	startup_enabled: bool
) -> void:
	var t_idx := THEME_KEYS.find(theme_key)
	if t_idx >= 0:
		_theme_opt.select(t_idx)

	_sens_slider.set_value_no_signal(sensitivity)
	_sens_val_lbl.text = "%.1fx" % sensitivity

	_sound_chk.set_pressed_no_signal(sound_enabled)
	var p_idx := PROFILE_KEYS.find(sound_profile)
	if p_idx >= 0:
		_profile_opt.select(p_idx)
	_profile_opt.disabled = not sound_enabled

	_transparent_chk.set_pressed_no_signal(transparent_mode)
	_top_chk.set_pressed_no_signal(always_on_top)
	_startup_chk.set_pressed_no_signal(startup_enabled)


func open_near(widget_pos: Vector2i) -> void:
	var screen_idx := DisplayServer.window_get_current_screen()
	var usable := DisplayServer.screen_get_usable_rect(screen_idx)
	var target := widget_pos + Vector2i(285, 0)
	if target.x + size.x > usable.end.x:
		target.x = widget_pos.x - size.x - 15
	target.x = clampi(target.x, usable.position.x + 12, maxi(usable.position.x + 12, usable.end.x - size.x - 12))
	target.y = clampi(target.y, usable.position.y + 12, maxi(usable.position.y + 12, usable.end.y - size.y - 12))
	position = target
	popup()
	grab_focus()


func _make_label(txt: String) -> Label:
	var lbl := Label.new()
	lbl.text = txt
	lbl.add_theme_font_size_override("font_size", 13)
	lbl.add_theme_color_override("font_color", Color("#44403C"))
	return lbl


func _make_toggle(txt: String) -> CheckButton:
	var chk := CheckButton.new()
	chk.text = txt
	chk.add_theme_font_size_override("font_size", 13)
	chk.add_theme_color_override("font_color", Color("#1C1917"))
	chk.add_theme_color_override("font_hover_color", Color("#1C1917"))
	chk.add_theme_color_override("font_pressed_color", Color("#1C1917"))
	chk.add_theme_color_override("font_hover_pressed_color", Color("#1C1917"))
	chk.add_theme_color_override("font_focus_color", Color("#1C1917"))
	return chk


func _make_divider() -> HSeparator:
	var sep := HSeparator.new()
	return sep
