import { defineStore } from 'pinia'
import { ref } from 'vue'
import api from '../api'

export const useFlightStore = defineStore('flight', () => {
  const searchParams = ref({ from: 'DEL', to: 'BOM', date: '2026-12-10', passengers: 1 })
  const flights      = ref([])
  const selectedFlight = ref(null)
  const loading      = ref(false)
  const error        = ref(null)

  async function searchFlights() {
    loading.value = true
    error.value   = null
    try {
      const { data } = await api.searchFlights(searchParams.value)
      flights.value = data
    } catch (err) {
      error.value   = err.response?.data?.detail ?? err.message
      flights.value = []
    } finally {
      loading.value = false
    }
  }

  async function fetchFlight(id) {
    loading.value = true
    error.value   = null
    try {
      const { data } = await api.getFlight(id)
      selectedFlight.value = data
    } catch (err) {
      error.value = err.response?.data?.detail ?? err.message
    } finally {
      loading.value = false
    }
  }

  return { searchParams, flights, selectedFlight, loading, error, searchFlights, fetchFlight }
})
