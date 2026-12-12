import PingPackKit
import SwiftUI

struct AddFriendSheet: View {
    private enum Mode {
        case scan, myCode
    }

    @Bindable var book: FriendBook
    @Environment(\.dismiss) private var dismiss
    @State private var mode = Mode.scan
    @State private var typingCode = !FriendScanner.isAvailable
    @State private var typedID = ""
    @State private var added: String?
    @State private var rejected = false

    var body: some View {
        NavigationStack {
            VStack(spacing: Brand.Space.l) {
                Picker("Mod", selection: $mode) {
                    Text("Scanează").tag(Mode.scan)
                    Text("Codul meu").tag(Mode.myCode)
                }
                .pickerStyle(.segmented)
                if let added {
                    AddedFriend(name: book.name(of: added), color: book.color(of: added))
                        .transition(.scale(scale: 0.9).combined(with: .opacity))
                }
                switch mode {
                case .scan: scanner
                case .myCode: myCode
                }
            }
            .padding(.horizontal, Brand.Space.xl)
            .padding(.top, Brand.Space.s)
            .frame(maxHeight: .infinity, alignment: .top)
            .background(Color.ppNight900)
            .toolbarBackground(Color.ppNight900, for: .navigationBar)
            .toolbar {
                ToolbarItem(placement: .principal) {
                    Text("Adaugă în gașcă")
                        .font(.display(17, relativeTo: .headline))
                        .foregroundStyle(Color.ppPaper)
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Gata") { dismiss() }
                }
            }
            .navigationTitle("Adaugă un prieten")
            .navigationBarTitleDisplayMode(.inline)
            .sensoryFeedback(.success, trigger: added)
            .animation(Brand.Motion.sheet, value: mode)
            .animation(Brand.Motion.land, value: added)
        }
        .presentationBackground(Color.ppNight900)
    }

    @ViewBuilder
    private var scanner: some View {
        if FriendScanner.isAvailable {
            FriendScanner { code in
                guard let id = book.add(code: code) else { return }
                added = id
                mode = .myCode
            }
            .clipShape(.rect(cornerRadius: Brand.Radius.panel))
            .overlay { ViewfinderCorners().padding(48) }
            .overlay(alignment: .bottom) {
                Text("Îndreaptă camera spre codul de pe telefonul prietenului")
                    .font(.footnote.weight(.medium))
                    .foregroundStyle(Color.ppPaper)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, Brand.Space.m)
                    .padding(.vertical, Brand.Space.s)
                    .background(Color.ppNight950.opacity(0.8), in: .capsule)
                    .padding()
            }
        } else {
            ContentUnavailableView("Camera nu e disponibilă", systemImage: "camera", description: Text("Scrie de mână codul de sub QR-ul prietenului."))
                .foregroundStyle(Color.ppMist300)
        }
        if typingCode {
            HStack(spacing: Brand.Space.s) {
                TextField("Codul prietenului, de exemplu C", text: $typedID)
                    .textInputAutocapitalization(.characters)
                    .autocorrectionDisabled()
                    .brandField()
                    .onSubmit(addTyped)
                Button("Adaugă", action: addTyped)
                    .font(.headline)
                    .foregroundStyle(Color.ppNight950)
                    .padding(.horizontal, Brand.Space.l)
                    .frame(minHeight: 48)
                    .background(Color.ppLime, in: .capsule)
            }
            if rejected {
                Text("Ăsta e codul tău. Scrie codul unui prieten.")
                    .font(.footnote)
                    .foregroundStyle(Color.ppPaper)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
        } else {
            Button("Scrie codul de mână") { typingCode = true }
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(Color.ppMist300)
                .frame(minHeight: 44)
        }
    }

    private var myCode: some View {
        VStack(spacing: Brand.Space.l) {
            QRCode(text: book.code)
                .padding(Brand.Space.l)
                .background(Color.ppPaper, in: .rect(cornerRadius: Brand.Radius.panel))
                .frame(maxWidth: 260)
                .accessibilityLabel("Codul tău QR")
            Text("Codul tău: \(book.me)")
                .font(.mono(17, relativeTo: .headline))
                .foregroundStyle(Color.ppPaper)
            TextField("Numele tău, ca să te recunoască", text: $book.myName)
                .textContentType(.givenName)
                .brandField()
            Text("Prietenul scanează codul și vă vedeți amândoi în listă.")
                .font(.footnote)
                .foregroundStyle(Color.ppMist300)
                .multilineTextAlignment(.center)
            Spacer()
        }
    }

    private func addTyped() {
        guard !typedID.trimmingCharacters(in: .whitespaces).isEmpty else { return }
        added = book.add(id: typedID)
        rejected = added == nil
        if !rejected {
            typedID = ""
        }
    }
}

/// Momentul în care un prieten intră în gașcă: punctul lui aterizează și pleacă două unde din el.
private struct AddedFriend: View {
    let name: String
    let color: Color
    @State private var landed = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        HStack(spacing: Brand.Space.l) {
            ZStack {
                ForEach([76.0, 56.0], id: \.self) { size in
                    Circle()
                        .stroke(color.opacity(size > 60 ? 0.25 : 0.5), lineWidth: 2)
                        .frame(width: size, height: size)
                        .scaleEffect(landed ? 1 : 0.4)
                        .opacity(landed ? 1 : 0)
                }
                FriendAvatar(name: name, color: color, size: 40)
                    .scaleEffect(landed ? 1 : 0)
            }
            .frame(width: 76, height: 76)
            VStack(alignment: .leading, spacing: 2) {
                Text("\(name) e în gașcă")
                    .font(.display(17, relativeTo: .headline))
                    .foregroundStyle(Color.ppPaper)
                Text("Te vede și el când sunteți în rază.")
                    .font(.footnote)
                    .foregroundStyle(Color.ppMist300)
            }
            Spacer(minLength: 0)
        }
        .accessibilityElement(children: .combine)
        .onAppear {
            withAnimation(reduceMotion ? .easeOut(duration: 0.2) : Brand.Motion.land) { landed = true }
        }
    }
}

private struct ViewfinderCorners: View {
    var body: some View {
        GeometryReader { proxy in
            let side = min(proxy.size.width, proxy.size.height), arm = 40.0, r = 16.0
            Path { path in
                let rect = CGRect(x: (proxy.size.width - side) / 2, y: (proxy.size.height - side) / 2, width: side, height: side)
                for (corner, sx, sy) in [(CGPoint(x: rect.minX, y: rect.minY), 1.0, 1.0), (CGPoint(x: rect.maxX, y: rect.minY), -1.0, 1.0), (CGPoint(x: rect.minX, y: rect.maxY), 1.0, -1.0), (CGPoint(x: rect.maxX, y: rect.maxY), -1.0, -1.0)] {
                    path.move(to: CGPoint(x: corner.x, y: corner.y + sy * arm))
                    path.addArc(tangent1End: corner, tangent2End: CGPoint(x: corner.x + sx * arm, y: corner.y), radius: r)
                    path.addLine(to: CGPoint(x: corner.x + sx * arm, y: corner.y))
                }
            }
            .stroke(Color.ppPaper, style: StrokeStyle(lineWidth: 4, lineCap: .round))
        }
        .accessibilityHidden(true)
    }
}

private extension View {
    func brandField() -> some View {
        padding(.horizontal, Brand.Space.l)
            .frame(minHeight: 52)
            .background(Color.ppNight800, in: .rect(cornerRadius: Brand.Radius.card))
            .overlay(RoundedRectangle(cornerRadius: Brand.Radius.card).strokeBorder(Color.ppNight700))
            .foregroundStyle(Color.ppPaper)
            .tint(Color.ppCyan)
    }
}
