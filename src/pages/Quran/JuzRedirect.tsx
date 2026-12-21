import { Navigate, useParams } from "react-router-dom"
import { ErrorState, Spinner } from "@/components/shared/states"
import { useAsync } from "@/hooks/useAsync"
import { getJuzFirstPage } from "@/services/quran/api"

export default function JuzRedirect() {
  const { n } = useParams()
  const juz = Number(n)
  const valid = Number.isInteger(juz) && juz >= 1 && juz <= 30
  const { data, error, reload } = useAsync(() => (valid ? getJuzFirstPage(juz) : Promise.reject(new Error("Juz must be between 1 and 30."))), [juz])
  if (error) return <ErrorState message={error} onRetry={reload} />
  if (!data) return <Spinner />
  return <Navigate to={`/quran/mushaf/${data}`} replace />
}
