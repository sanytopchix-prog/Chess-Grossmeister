# Сборка Android APK и Windows EXE

Проект подготовлен для сборки настоящих установочных файлов:
- **Android APK** — через Capacitor (`capacitor.config.json`)
- **Windows EXE (установщик + portable)** — через Electron (`desktop/electron-builder.json`)

## Вариант 1: Автоматическая сборка через GitHub Actions (проще всего)

1. Синхронизируйте проект с репозиторием на GitHub.
2. Откройте вкладку **Actions** → **Build Android APK & Windows EXE** → **Run workflow**.
3. После завершения скачайте готовые файлы из раздела **Artifacts**:
   - `Grossmeister-Android-APK` (`app-debug.apk`)
   - `Grossmeister-Windows-EXE` (`Grossmeister-Setup-*.exe` и `Grossmeister-Portable-*.exe`)

## Вариант 2: Локальная сборка на вашем компьютере

### Windows EXE
Требуется Node.js 22+:
```bash
npm install
npm run build
npm install --no-save electron electron-builder
npx electron-builder --win --config desktop/electron-builder.json
```
Готовые файлы появятся в папке `release/`.

Приложение автоматически открывает онлайн-клуб (турниры, новости, друзья, игра по сети), а при отсутствии интернета переключается на встроенную автономную версию. Режим можно переключить вручную в меню **Игра**.

### Android APK
Требуется Node.js 22+, JDK 21 и Android Studio / Android SDK:
```bash
npm install
npm run build
npm install --no-save @capacitor/core @capacitor/cli @capacitor/android
npx cap add android
npx cap sync android
cd android
./gradlew assembleDebug
```
Готовый APK появится по пути `android/app/build/outputs/apk/debug/app-debug.apk`.
