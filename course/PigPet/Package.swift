// swift-tools-version:5.9
import PackageDescription

let package = Package(
    name: "PigPet",
    platforms: [.macOS(.v14)],
    targets: [
        .executableTarget(
            name: "PigPet",
            path: "Sources/PigPet",
            resources: [.process("Resources")]
        )
    ]
)
