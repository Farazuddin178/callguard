import com.android.build.api.artifact.ScopedArtifact
import com.android.build.api.artifact.SingleArtifact
import com.android.build.api.variant.ScopedArtifacts
import java.util.zip.ZipFile
import java.net.URI
import javax.inject.Inject
import org.gradle.api.tasks.testing.Test

plugins {
    id("com.android.application")
}

android {
    namespace = "org.callguard.android"
    compileSdk = 36

    defaultConfig {
        applicationId = "org.callguard.android"
        minSdk = 26
        targetSdk = 36
        versionCode = providers.environmentVariable("CALLGUARD_VERSION_CODE").orNull?.toInt() ?: 1
        versionName = providers.environmentVariable("CALLGUARD_VERSION_NAME").orNull ?: "0.1.0"
        val semanticBase = providers.environmentVariable("CALLGUARD_SCAM_MODEL_BASE")
            .orElse("https://callguard-six.vercel.app/scam-model/").get()
        val semanticUri = URI(semanticBase)
        require(semanticBase.matches(Regex("https://[a-zA-Z0-9.-]+(?::[0-9]+)?/[a-zA-Z0-9_/.-]*")) &&
            semanticUri.host != null && semanticUri.path.endsWith('/')) {
            "CALLGUARD_SCAM_MODEL_BASE must be an HTTPS directory URL ending in /."
        }
        buildConfigField("String", "SCAM_MODEL_BASE", "\"$semanticBase\"")
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    androidResources {
        noCompress += "mp3"
        localeFilters += listOf("en", "hi")
    }
    buildFeatures.buildConfig = true

    val releaseKeystore = providers.environmentVariable("CALLGUARD_KEYSTORE").orNull
    if (!releaseKeystore.isNullOrBlank()) {
        signingConfigs.create("distribution") {
            storeFile = file(releaseKeystore)
            storePassword = providers.environmentVariable("CALLGUARD_STORE_PASSWORD").get()
            keyAlias = providers.environmentVariable("CALLGUARD_KEY_ALIAS").get()
            keyPassword = providers.environmentVariable("CALLGUARD_KEY_PASSWORD").get()
        }
        buildTypes.getByName("release").signingConfig = signingConfigs.getByName("distribution")
    }
}

java {
    toolchain.languageVersion.set(JavaLanguageVersion.of(17))
}

kotlin {
    jvmToolchain(17)
}

abstract class PreparePracticeAssets : DefaultTask() {
    @get:InputFiles
    @get:PathSensitive(PathSensitivity.RELATIVE)
    abstract val inputsToCopy: ConfigurableFileCollection

    @get:OutputDirectory
    abstract val outputDirectory: DirectoryProperty

    @get:Inject
    abstract val fileOperations: FileSystemOperations

    @TaskAction
    fun copyAssets() {
        fileOperations.sync {
            from(inputsToCopy)
            into(outputDirectory)
        }
    }
}

abstract class PrepareSemanticAssets : DefaultTask() {
    @get:InputFiles
    @get:PathSensitive(PathSensitivity.RELATIVE)
    abstract val manifest: ConfigurableFileCollection

    @get:InputFiles
    @get:PathSensitive(PathSensitivity.RELATIVE)
    abstract val releaseManifest: ConfigurableFileCollection

    @get:InputFiles
    @get:PathSensitive(PathSensitivity.RELATIVE)
    abstract val runtime: ConfigurableFileCollection

    @get:OutputDirectory
    abstract val outputDirectory: DirectoryProperty

    @get:Inject
    abstract val fileOperations: FileSystemOperations

    @TaskAction
    fun copyAssets() {
        val pin = manifest.singleFile.takeIf { it.isFile } ?: releaseManifest.singleFile
        val web = runtime.singleFile
        if (pin.isFile) check(web.resolve("index.html").isFile) { "Run npm run build:android-semantic first." }
        fileOperations.sync {
            if (pin.isFile) into("semantic-runtime") {
                from(web)
                from(pin) { rename { "manifest.json" } }
            }
            into(outputDirectory)
        }
    }
}

androidComponents.onVariants { variant ->
    val practice = tasks.register<PreparePracticeAssets>(
        "prepare${variant.name.replaceFirstChar { it.uppercaseChar() }}PracticeAssets",
    ) {
        val repository = rootProject.layout.projectDirectory
        inputsToCopy.from(repository.file("../public/samples/hi-parcel.mp3"))
        inputsToCopy.from(repository.file("../THIRD_PARTY_NOTICES.md"))
    }
    variant.sources.assets?.addGeneratedSourceDirectory(practice, PreparePracticeAssets::outputDirectory)
    val semantic = tasks.register<PrepareSemanticAssets>(
        "prepare${variant.name.replaceFirstChar { it.uppercaseChar() }}SemanticAssets",
    ) {
        val benchmarkPin = providers.environmentVariable("CALLGUARD_STAGE13_BENCHMARK_MANIFEST")
        if (variant.buildType == "debug" && benchmarkPin.isPresent) {
            val file = rootProject.file(benchmarkPin.get())
            require(file.isFile) { "Stage 13 benchmark manifest does not exist." }
            manifest.from(file)
        } else {
            manifest.from(rootProject.layout.projectDirectory.file("../public/scam-model/manifest.json"))
        }
        releaseManifest.from(rootProject.layout.projectDirectory.file("../training/stage13-release-manifest.json"))
        runtime.from(layout.buildDirectory.dir("semantic-web/semantic-runtime"))
    }
    variant.sources.assets?.addGeneratedSourceDirectory(semantic, PrepareSemanticAssets::outputDirectory)
}

abstract class CheckReleaseEvalIsolation : DefaultTask() {
    @get:InputFile
    @get:PathSensitive(PathSensitivity.NONE)
    abstract val manifest: RegularFileProperty

    @get:Classpath
    abstract val classJars: ListProperty<RegularFile>

    @get:Classpath
    abstract val classDirectories: ListProperty<Directory>

    @TaskAction
    fun verify() {
        val xml = manifest.get().asFile.readText()
        for ((name, action) in listOf("EvalClipReceiver" to "EVAL_CLIP", "SetupReadinessReceiver" to "READINESS")) {
            val receiver = "org/callguard/android/$name.class"
            check(name !in xml && "org.callguard.android.debug.$action" !in xml) {
                "The release manifest contains the $name debug receiver or action."
            }
            check(classDirectories.get().none { it.file(receiver).asFile.exists() } &&
                classJars.get().none { jar -> ZipFile(jar.asFile).use { it.getEntry(receiver) != null } }) {
                "The release classes contain $name."
            }
        }
    }
}

androidComponents.onVariants(androidComponents.selector().withBuildType("release")) { variant ->
    val verification = tasks.register<CheckReleaseEvalIsolation>("checkReleaseEvalIsolation") {
        manifest.set(variant.artifacts.get(SingleArtifact.MERGED_MANIFEST))
    }
    variant.artifacts.forScope(ScopedArtifacts.Scope.PROJECT).use(verification)
        .toGet(ScopedArtifact.CLASSES, CheckReleaseEvalIsolation::classJars, CheckReleaseEvalIsolation::classDirectories)
    tasks.named("check").configure { dependsOn(verification) }
}

dependencies {
    implementation("androidx.javascriptengine:javascriptengine:1.1.1")
    implementation("com.alphacephei:vosk-android:0.3.75@aar")
    implementation("net.java.dev.jna:jna:5.18.1@aar")
    testImplementation("junit:junit:4.13.2")
}

tasks.withType<Test>().configureEach {
    inputs.file(layout.projectDirectory.file("src/main/assets/detect.js"))
}
