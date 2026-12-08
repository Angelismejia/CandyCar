import { io, type Socket } from 'socket.io-client';
import {
  CUENTA, SOCIAL, SOCIAL_SRV,
  type PerfilConRelacion, type PerfilPublico, type RespuestaCuenta, type ResumenAmigo,
  type Sesion, type SolicitudAmistad,
} from '@candy-car/shared';

const SESSION_KEY = 'candycar.cuenta.token';
type Listener = (session: Sesion | null, connected: boolean) => void;
export interface SocialSnapshot { amigos: ResumenAmigo[]; solicitudes: SolicitudAmistad[] }

function serverUrl(): string {
  const configured = import.meta.env.VITE_SERVER_URL as string | undefined;
  if (configured) return configured;
  return import.meta.env.DEV
    ? `${location.protocol}//${location.hostname}:8787`
    : location.origin;
}

class AccountClient {
  private socket: Socket | null = null;
  private listeners = new Set<Listener>();
  private socialListeners = new Set<(snapshot: SocialSnapshot) => void>();
  private socialSnapshot: SocialSnapshot = { amigos: [], solicitudes: [] };
  private session: Sesion | null = null;
  private connected = false;
  private resumePending = false;

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.session, this.connected);
    this.connect();
    return () => this.listeners.delete(listener);
  }

  private connect(): void {
    if (this.socket) return;
    const socket = io(serverUrl(), { transports: ['websocket', 'polling'], reconnection: true, timeout: 8000 });
    this.socket = socket;
    socket.on(SOCIAL_SRV.amigos, (amigos: ResumenAmigo[]) => {
      this.socialSnapshot = { ...this.socialSnapshot, amigos };
      this.notifySocial();
    });
    socket.on(SOCIAL_SRV.solicitudes, (solicitudes: SolicitudAmistad[]) => {
      this.socialSnapshot = { ...this.socialSnapshot, solicitudes };
      this.notifySocial();
    });
    /*
      Perfil actualizado desde el servidor, al acabar una carrera online.

      El token y la caducidad no vienen en el aviso y no se tocan: lo que
      cambia es el perfil. Si no hay sesion abierta se ignora, que es lo
      que pasa si el aviso llega justo despues de salir.
    */
    socket.on(SOCIAL_SRV.perfil, (perfil: PerfilPublico) => {
      if (!this.session) return;
      this.setSession({ ...this.session, perfil });
    });
    socket.on('connect', () => {
      this.connected = true;
      this.notify();
      void this.resume();
    });
    socket.on('disconnect', () => {
      // Keep the locally displayed session while the socket reconnects.
      this.connected = false;
      this.notify();
    });
  }

  private async resume(): Promise<void> {
    if (this.resumePending) return;
    const token = this.readToken();
    if (!token || !this.socket?.connected) return;
    this.resumePending = true;
    try {
      const response = await this.emit<{ ok: boolean; sesion?: Sesion }>(CUENTA.reanudar, { token });
      if (response.ok && response.sesion) this.setSession(response.sesion);
      else this.setSession(null);
    } catch {
      // A later reconnect retries the saved session.
    } finally {
      this.resumePending = false;
    }
  }

  async enter(usuario: string, clave: string): Promise<RespuestaCuenta> {
    const response = await this.emit<RespuestaCuenta>(CUENTA.entrar, { usuario, clave });
    if (response.sesion) this.setSession(response.sesion);
    return response;
  }

  async register(datos: { usuario: string; clave: string; nombre: string; personaje: string }): Promise<RespuestaCuenta> {
    const response = await this.emit<RespuestaCuenta>(CUENTA.registrar, datos);
    if (response.sesion) this.setSession(response.sesion);
    return response;
  }

  async changePassword(claveActual: string, claveNueva: string): Promise<{ ok: boolean; error?: string }> {
    return this.emit<{ ok: boolean; error?: string }>(CUENTA.cambiarClave, { claveActual, claveNueva });
  }

  subscribeSocial(listener: (snapshot: SocialSnapshot) => void): () => void {
    this.socialListeners.add(listener);
    listener(this.socialSnapshot);
    this.connect();
    return () => this.socialListeners.delete(listener);
  }

  searchUsers(texto: string): Promise<PerfilConRelacion[]> {
    return this.emit<PerfilConRelacion[]>(CUENTA.buscar, { texto });
  }

  requestFriend(id: string): Promise<{ ok: boolean; error?: string; aceptada?: boolean }> {
    return this.emit(SOCIAL.pedirAmistad, { id });
  }

  respondFriendRequest(id: string, aceptar: boolean): Promise<{ ok: boolean; error?: string }> {
    return this.emit(SOCIAL.responderAmistad, { id, aceptar });
  }

  async logout(): Promise<void> {
    if (this.socket?.connected) this.socket.emit(CUENTA.salir);
    this.setSession(null);
  }

  private emit<T>(event: string, payload: unknown): Promise<T> {
    this.connect();
    return new Promise((resolve, reject) => {
      const send = (): void => {
        if (!this.socket?.connected) return reject(new Error('No se pudo conectar con el servidor.'));
        this.socket.timeout(10_000).emit(event, payload, (error: Error | null, result: T) => {
          if (error) reject(new Error('El servidor tardó demasiado en responder.'));
          else resolve(result);
        });
      };
      if (this.socket?.connected) send();
      else {
        const socket = this.socket!;
        const timeout = window.setTimeout(() => {
          socket.off('connect', send);
          reject(new Error('No se pudo conectar con Candy Car. Comprueba que el servidor esté iniciado.'));
        }, 9000);
        socket.once('connect', () => {
          window.clearTimeout(timeout);
          send();
        });
      }
    });
  }

  private readToken(): string | null {
    try { return localStorage.getItem(SESSION_KEY); } catch { return null; }
  }

  private setSession(session: Sesion | null): void {
    this.session = session;
    try {
      if (session) localStorage.setItem(SESSION_KEY, session.token);
      else localStorage.removeItem(SESSION_KEY);
    } catch { /* Private browsing may disable persistent storage. */ }
    this.notify();
  }

  private notify(): void {
    for (const listener of this.listeners) listener(this.session, this.connected);
  }

  private notifySocial(): void {
    for (const listener of this.socialListeners) listener(this.socialSnapshot);
  }
}

export const accountClient = new AccountClient();
