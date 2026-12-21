import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { RouterProvider } from "react-router-dom"
import "@fontsource-variable/inter"
import "@fontsource/noto-naskh-arabic/400.css"
import "@fontsource/noto-naskh-arabic/700.css"
import "@fontsource/amiri-quran/400.css"
import "./index.css"
import { router } from "@/app/router"
import { PrefsProvider } from "@/app/prefs"
import { AuthProvider } from "@/app/AuthProvider"
import { AudioProvider } from "@/components/audio/AudioProvider"

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PrefsProvider>
      <AuthProvider>
        <AudioProvider>
          <RouterProvider router={router} />
        </AudioProvider>
      </AuthProvider>
    </PrefsProvider>
  </StrictMode>
)
