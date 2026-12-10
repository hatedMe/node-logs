import { useEffect, useState } from 'react'
import { getModuleMockDelay, getModuleMockMode, MODULE_MOCK_ERROR_MESSAGE } from '../../mocks/modules'
import type { ModuleFilters, ModuleQueryContext } from '../../types/modules'
import type { ReportPageData } from '../../types/reports'
import { isValidRange } from '../../utils/date'

export type ReportScope = Pick<ModuleQueryContext, 'siteId' | 'rangePreset' | 'startDate' | 'endDate'>

function defaults({ rangePreset, startDate, endDate }: ReportScope): ModuleFilters {
  return { rangePreset, startDate, endDate, source: 'all', device: 'all', keyword: '' }
}

export function useReportPage(scope: ReportScope, fetchData: (context: ModuleQueryContext) => ReportPageData) {
  const { siteId, rangePreset, startDate, endDate } = scope
  const [previousScope, setPreviousScope] = useState(scope)
  const [draft, setDraft] = useState(() => defaults(scope))
  const [request, setRequest] = useState(() => ({ filters: draft, siteId }))
  const [result, setResult] = useState<{ data: ReportPageData; filters: ModuleFilters } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [validation, setValidation] = useState('')

  function query(filters: ModuleFilters) {
    setRequest({ filters, siteId })
    setLoading(true)
    setError('')
  }

  const datesChanged = rangePreset !== previousScope.rangePreset || startDate !== previousScope.startDate || endDate !== previousScope.endDate
  if (datesChanged || siteId !== previousScope.siteId) {
    const dates = { rangePreset, startDate, endDate }
    setPreviousScope(scope)
    if (datesChanged) {
      setDraft({ ...draft, ...dates })
      setValidation('')
    }
    query(datesChanged ? { ...request.filters, ...dates } : request.filters)
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        if (getModuleMockMode() === 'error') throw new Error(MODULE_MOCK_ERROR_MESSAGE)
        const data = fetchData({ ...request.filters, siteId: request.siteId })
        setResult({ data, filters: request.filters })
      } catch (e) {
        setResult(null)
        setError(e instanceof Error ? e.message : MODULE_MOCK_ERROR_MESSAGE)
      } finally {
        setLoading(false)
      }
    }, getModuleMockDelay())
    return () => window.clearTimeout(timer)
  }, [request, fetchData])

  function update(patch: Partial<ModuleFilters>) {
    setDraft((current) => ({ ...current, ...patch }))
    setValidation('')
  }

  function submit() {
    if (!isValidRange(draft.startDate, draft.endDate)) {
      setValidation('日期范围无效：结束日期不得早于开始日期')
      return
    }
    query(draft)
  }

  function reset() {
    const next = defaults(scope)
    setDraft(next)
    setValidation('')
    query(next)
  }

  return { draft, result, loading, error, validation, update, submit, reset, retry: () => query(request.filters) }
}
