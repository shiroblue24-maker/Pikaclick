class_name StartupManager
extends RefCounted

## Cross-platform OS auto-start manager for Windows, macOS, and Linux.
## Registers the exported Godot executable (or godot --path project) on boot.

const APP_ID := "PikaPulseWidget"

static func _get_launch_command() -> String:
	var exe_path := OS.get_executable_path()
	if OS.has_feature("editor"):
		var proj_dir := ProjectSettings.globalize_path("res://")
		return "\"%s\" --path \"%s\"" % [exe_path, proj_dir]
	return "\"%s\"" % exe_path


static func is_startup_enabled() -> bool:
	var os_name := OS.get_name()
	match os_name:
		"Windows":
			var out := []
			var code := OS.execute("reg", [
				"query",
				"HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run",
				"/v",
				APP_ID
			], out, true)
			return code == 0
		"macOS":
			var plist_path := OS.get_environment("HOME") + "/Library/LaunchAgents/com.pikapulse.widget.plist"
			return FileAccess.file_exists(plist_path)
		"Linux":
			var desktop_path := OS.get_environment("HOME") + "/.config/autostart/pikapulse-widget.desktop"
			return FileAccess.file_exists(desktop_path)
	return false


static func set_startup_enabled(enable: bool) -> bool:
	var os_name := OS.get_name()
	var cmd := _get_launch_command()

	match os_name:
		"Windows":
			if enable:
				var code := OS.execute("reg", [
					"add",
					"HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run",
					"/v",
					APP_ID,
					"/t",
					"REG_SZ",
					"/d",
					cmd,
					"/f"
				], [], true)
				return code == 0
			else:
				var code := OS.execute("reg", [
					"delete",
					"HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run",
					"/v",
					APP_ID,
					"/f"
				], [], true)
				return code == 0

		"macOS":
			var dir_path := OS.get_environment("HOME") + "/Library/LaunchAgents"
			var plist_path := dir_path + "/com.pikapulse.widget.plist"
			if enable:
				DirAccess.make_dir_recursive_absolute(dir_path)
				var exe := OS.get_executable_path()
				var args_xml := "<string>%s</string>" % exe
				if OS.has_feature("editor"):
					args_xml += "\n\t\t<string>--path</string>\n\t\t<string>%s</string>" % ProjectSettings.globalize_path("res://")
				var plist := """<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>Label</key>
	<string>com.pikapulse.widget</string>
	<key>ProgramArguments</key>
	<array>
		%s
	</array>
	<key>RunAtLoad</key>
	<true/>
</dict>
</plist>
""" % args_xml
				var f := FileAccess.open(plist_path, FileAccess.WRITE)
				if f:
					f.store_string(plist)
					f.close()
					return true
			else:
				if FileAccess.file_exists(plist_path):
					DirAccess.remove_absolute(plist_path)
				return true

		"Linux":
			var dir_path := OS.get_environment("HOME") + "/.config/autostart"
			var desktop_path := dir_path + "/pikapulse-widget.desktop"
			if enable:
				DirAccess.make_dir_recursive_absolute(dir_path)
				var desktop := """[Desktop Entry]
Type=Application
Name=PikaPulse Widget
Exec=%s
X-GNOME-Autostart-enabled=true
""" % cmd
				var f := FileAccess.open(desktop_path, FileAccess.WRITE)
				if f:
					f.store_string(desktop)
					f.close()
					return true
			else:
				if FileAccess.file_exists(desktop_path):
					DirAccess.remove_absolute(desktop_path)
				return true

	return false
