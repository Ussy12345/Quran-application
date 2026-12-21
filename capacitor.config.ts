// Android/iOS packaging (later). Not needed to develop or test the web app.
//   npm i @capacitor/core @capacitor/cli @capacitor/android
//   npm run build && npx cap add android && npx cap sync && npx cap open android
const config = {
  appId: "app.quranhifz.ai", // change to your own reverse-domain id before publishing
  appName: "Quran Hifz AI",
  webDir: "dist",
  server: { androidScheme: "https" },
}
export default config
