import PingPackKit
import SwiftUI

struct DemoSettings: View {
    @Binding var node: DemoNode
    let mesh: MeshNode
    @Bindable var positioning: Positioning
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Picker("Telefonul", selection: $node) {
                        ForEach(DemoNode.allCases, id: \.self) { node in
                            Text(node.rawValue).tag(node)
                        }
                    }
                    .pickerStyle(.segmented)
                    .listRowBackground(Color.ppNight900)
                } header: {
                    Text("Telefonul din demo")
                } footer: {
                    Text("Fiecare telefon din demo are altă literă. Schimbarea repornește conexiunea.")
                }
                Section("Rețea") {
                    LabeledContent("Vecini direcți", value: mesh.neighbors.isEmpty ? "niciunul" : mesh.neighbors.sorted().formatted())
                        .listRowBackground(Color.ppNight900)
                }
                Section {
                    Toggle("GPS real", isOn: $positioning.usesGPS)
                        .tint(Color.ppCyan)
                        .listRowBackground(Color.ppNight900)
                } footer: {
                    Text("Oprit: fiecare telefon are o poziție simulată, pentru sală.")
                }
            }
            .scrollContentBackground(.hidden)
            .background(Color.ppNight950)
            .navigationTitle("Setări demo")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                Button("Gata") { dismiss() }
            }
        }
    }
}
