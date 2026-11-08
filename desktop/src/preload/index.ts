import { contextBridge } from 'electron'

const api = {}

contextBridge.exposeInMainWorld('flutter', api)
