import Foundation
import Cocoa

// Zero-install macOS CGEventTap UDP bridge for Godot 4 (127.0.0.1:47821).
// Requires Accessibility permission on macOS for global keyboard listening.

let host = "127.0.0.1"
let port: UInt16 = 47821

let sock = socket(AF_INET, SOCK_DGRAM, 0)
var addr = sockaddr_in()
addr.sin_family = sa_family_t(AF_INET)
addr.sin_port = port.bigEndian
addr.sin_addr.s_addr = inet_addr(host)

var parentPid: Int32 = 0
if let idx = CommandLine.arguments.firstIndex(of: "--parent-pid"),
   idx + 1 < CommandLine.arguments.count,
   let parsed = Int32(CommandLine.arguments[idx + 1]) {
    parentPid = parsed
}

func sendKey(_ label: String) {
    let payload = "{\"key\":\"\(label)\"}"
    payload.withCString { ptr in
        withUnsafePointer(to: &addr) { addrPtr in
            addrPtr.withMemoryRebound(to: sockaddr.self, capacity: 1) { sockAddrPtr in
                _ = sendto(sock, ptr, strlen(ptr), 0, sockAddrPtr, socklen_t(MemoryLayout<sockaddr_in>.size))
            }
        }
    }
}

let mask = (1 << CGEventType.keyDown.rawValue)
let tap = CGEvent.tapCreate(
    tap: .cgSessionEventTap,
    place: .headInsertEventTap,
    options: .listenOnly,
    eventsOfInterest: CGEventMask(mask),
    callback: { _, type, event, _ in
        if type == .keyDown {
            let isRepeat = event.getIntegerValueField(.keyboardEventAutorepeat)
            if isRepeat == 0 {
                let code = event.getIntegerValueField(.keyboardEventKeycode)
                sendKey("K\(code)")
            }
        }
        return Unmanaged.passUnretained(event)
    },
    userInfo: nil
)

if let tap = tap {
    let source = CFMachPortCreateRunLoopSource(kCFAllocatorDefault, tap, 0)
    CFRunLoopAddSource(CFRunLoopGetCurrent(), source, .commonModes)
    CGEvent.tapEnable(tap: tap, enable: true)

    if parentPid > 0 {
        Timer.scheduledTimer(withTimeInterval: 1.0, repeats: true) { _ in
            if kill(parentPid, 0) != 0 {
                exit(0)
            }
        }
    }
    CFRunLoopRun()
}
