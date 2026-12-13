import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '../views/HomeView.vue'
import FlightsView from '../views/FlightsView.vue'
import SeatSelectionView from '../views/SeatSelectionView.vue'
import BookingView from '../views/BookingView.vue'
import ConfirmationView from '../views/ConfirmationView.vue'

export default createRouter({
  history: createWebHistory(),
  scrollBehavior: () => ({ top: 0 }),
  routes: [
    { path: '/',                    component: HomeView },
    { path: '/flights',             component: FlightsView },
    { path: '/flights/:id/seats',   component: SeatSelectionView },
    { path: '/booking',             component: BookingView },
    { path: '/confirmation/:ref',   component: ConfirmationView },
  ],
})
