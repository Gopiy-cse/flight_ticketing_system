import { Router } from 'express'
import { addonCatalog } from '../addons.js'

const router = Router()

router.get('/', (_req, res) => res.json(addonCatalog()))

export default router
