import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, isAdminUser, OperationType } from './firebase.ts';
import type {
  AlertRuleRecord,
  IncidentRecord,
  IncidentStatus,
  MaintenanceWindowRecord,
  PortNoteRecord,
  Severity,
  TopologyOverrideRecord,
} from '../types/soc.ts';

function sanitizeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now()}-${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 120);
}

function safeDeviceId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_\-:/]/g, '-').slice(0, 80) || 'unknown-device';
}

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export async function ensureUserProfile(user: {
  uid: string;
  displayName: string | null;
  email: string | null;
  emailVerified: boolean;
}) {
  if (!user.email || !user.emailVerified) return;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName: (user.displayName || user.email.split('@')[0] || 'Operator').slice(0, 80),
        email: user.email.slice(0, 160),
        department: 'IUB Network Operations',
        role: 'operator',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }
}

export function subscribeIncidents(
  uid: string,
  email: string | null,
  emailVerified: boolean,
  onData: (rows: IncidentRecord[]) => void,
  onError: (msg: string) => void
): Unsubscribe {
  const colPath = 'incidents';
  const admin = isAdminUser(email, emailVerified);
  const q = admin
    ? query(collection(db, colPath), limit(100))
    : query(collection(db, colPath), where('ownerId', '==', uid), limit(100));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: IncidentRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? ''),
          deviceId: String(data.deviceId ?? ''),
          deviceName: String(data.deviceName ?? ''),
          portId: String(data.portId ?? ''),
          title: String(data.title ?? ''),
          description: String(data.description ?? ''),
          severity: (data.severity as Severity) || 'warning',
          status: (data.status as IncidentStatus) || 'open',
          assignee: String(data.assignee ?? ''),
          resolutionNote: String(data.resolutionNote ?? ''),
          createdAt: tsToIso(data.createdAt),
          updatedAt: tsToIso(data.updatedAt),
        };
      });
      items.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      onData(items);
    },
    (error) => {
      onError(error.message);
      handleFirestoreError(error, OperationType.LIST, colPath);
    }
  );
}

export async function createIncident(
  ownerId: string,
  input: {
    deviceId: string;
    deviceName: string;
    portId?: string;
    title: string;
    description: string;
    severity: Severity;
    assignee?: string;
  }
) {
  const id = sanitizeId('inc');
  const path = `incidents/${id}`;
  try {
    await setDoc(doc(db, 'incidents', id), {
      ownerId,
      deviceId: safeDeviceId(input.deviceId),
      deviceName: input.deviceName.trim().slice(0, 100) || 'Unknown Device',
      portId: (input.portId ?? '').trim().slice(0, 40),
      title: input.title.trim().slice(0, 120),
      description: input.description.trim().slice(0, 1000),
      severity: input.severity,
      status: 'open',
      assignee: (input.assignee ?? '').trim().slice(0, 80),
      resolutionNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateIncidentStatus(
  id: string,
  status: IncidentStatus,
  resolutionNote: string
) {
  const path = `incidents/${id}`;
  try {
    await updateDoc(doc(db, 'incidents', id), {
      status,
      resolutionNote: resolutionNote.trim().slice(0, 600),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeIncident(id: string) {
  const path = `incidents/${id}`;
  try {
    await deleteDoc(doc(db, 'incidents', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribePortNotes(
  uid: string,
  email: string | null,
  emailVerified: boolean,
  onData: (rows: PortNoteRecord[]) => void,
  onError: (msg: string) => void
): Unsubscribe {
  const colPath = 'portNotes';
  const admin = isAdminUser(email, emailVerified);
  const q = admin
    ? query(collection(db, colPath), limit(150))
    : query(collection(db, colPath), where('ownerId', '==', uid), limit(150));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: PortNoteRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? ''),
          deviceId: String(data.deviceId ?? ''),
          portId: String(data.portId ?? ''),
          note: String(data.note ?? ''),
          maintenanceFlag: Boolean(data.maintenanceFlag),
          createdAt: tsToIso(data.createdAt),
          updatedAt: tsToIso(data.updatedAt),
        };
      });
      items.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      onData(items);
    },
    (error) => {
      onError(error.message);
      handleFirestoreError(error, OperationType.LIST, colPath);
    }
  );
}

export async function savePortNote(
  ownerId: string,
  input: {
    id?: string;
    deviceId: string;
    portId?: string;
    note: string;
    maintenanceFlag: boolean;
  }
) {
  const isUpdate = Boolean(input.id);
  const id = input.id || sanitizeId('note');
  const path = `portNotes/${id}`;
  try {
    if (isUpdate) {
      await updateDoc(doc(db, 'portNotes', id), {
        note: input.note.trim().slice(0, 600),
        maintenanceFlag: Boolean(input.maintenanceFlag),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'portNotes', id), {
        ownerId,
        deviceId: safeDeviceId(input.deviceId),
        portId: (input.portId ?? '').trim().slice(0, 40),
        note: input.note.trim().slice(0, 600),
        maintenanceFlag: Boolean(input.maintenanceFlag),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, isUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export function subscribeAlertRules(
  uid: string,
  email: string | null,
  emailVerified: boolean,
  onData: (rows: AlertRuleRecord[]) => void,
  onError: (msg: string) => void
): Unsubscribe {
  const colPath = 'alertRules';
  const admin = isAdminUser(email, emailVerified);
  const q = admin
    ? query(collection(db, colPath), limit(100))
    : query(collection(db, colPath), where('ownerId', '==', uid), limit(100));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: AlertRuleRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? ''),
          name: String(data.name ?? ''),
          metric: (data.metric as AlertRuleRecord['metric']) || 'latency_ms',
          threshold: Number(data.threshold ?? 0),
          severity: (data.severity as Severity) || 'warning',
          scope: (data.scope as AlertRuleRecord['scope']) || 'all',
          enabled: Boolean(data.enabled),
          createdAt: tsToIso(data.createdAt),
          updatedAt: tsToIso(data.updatedAt),
        };
      });
      onData(items);
    },
    (error) => {
      onError(error.message);
      handleFirestoreError(error, OperationType.LIST, colPath);
    }
  );
}

export async function createAlertRule(
  ownerId: string,
  input: {
    name: string;
    metric: AlertRuleRecord['metric'];
    threshold: number;
    severity: Severity;
    scope: AlertRuleRecord['scope'];
  }
) {
  const id = sanitizeId('rule');
  const path = `alertRules/${id}`;
  try {
    await setDoc(doc(db, 'alertRules', id), {
      ownerId,
      name: input.name.trim().slice(0, 100),
      metric: input.metric,
      threshold: Math.max(0, Math.min(10000, Number(input.threshold) || 0)),
      severity: input.severity,
      scope: input.scope,
      enabled: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleAlertRule(id: string, enabled: boolean) {
  const path = `alertRules/${id}`;
  try {
    await updateDoc(doc(db, 'alertRules', id), {
      enabled,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeAlertRule(id: string) {
  const path = `alertRules/${id}`;
  try {
    await deleteDoc(doc(db, 'alertRules', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeMaintenanceWindows(
  uid: string,
  email: string | null,
  emailVerified: boolean,
  onData: (rows: MaintenanceWindowRecord[]) => void,
  onError: (msg: string) => void
): Unsubscribe {
  const colPath = 'maintenanceWindows';
  const admin = isAdminUser(email, emailVerified);
  const q = admin
    ? query(collection(db, colPath), limit(100))
    : query(collection(db, colPath), where('ownerId', '==', uid), limit(100));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: MaintenanceWindowRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? ''),
          title: String(data.title ?? ''),
          targetId: String(data.targetId ?? ''),
          targetName: String(data.targetName ?? ''),
          startTime: String(data.startTime ?? ''),
          endTime: String(data.endTime ?? ''),
          status: (data.status as MaintenanceWindowRecord['status']) || 'scheduled',
          createdAt: tsToIso(data.createdAt),
          updatedAt: tsToIso(data.updatedAt),
        };
      });
      onData(items);
    },
    (error) => {
      onError(error.message);
      handleFirestoreError(error, OperationType.LIST, colPath);
    }
  );
}

export async function createMaintenanceWindow(
  ownerId: string,
  input: {
    title: string;
    targetId: string;
    targetName: string;
    startTime: string;
    endTime: string;
  }
) {
  const id = sanitizeId('mw');
  const path = `maintenanceWindows/${id}`;
  try {
    await setDoc(doc(db, 'maintenanceWindows', id), {
      ownerId,
      title: input.title.trim().slice(0, 120),
      targetId: safeDeviceId(input.targetId),
      targetName: input.targetName.trim().slice(0, 100),
      startTime: input.startTime.trim().slice(0, 40),
      endTime: input.endTime.trim().slice(0, 40),
      status: 'scheduled',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMaintenanceStatus(
  id: string,
  status: MaintenanceWindowRecord['status']
) {
  const path = `maintenanceWindows/${id}`;
  try {
    await updateDoc(doc(db, 'maintenanceWindows', id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeTopologyOverrides(
  uid: string,
  email: string | null,
  emailVerified: boolean,
  onData: (rows: TopologyOverrideRecord[]) => void,
  onError: (msg: string) => void
): Unsubscribe {
  const colPath = 'topologyOverrides';
  const admin = isAdminUser(email, emailVerified);
  const q = admin
    ? query(collection(db, colPath), limit(150))
    : query(collection(db, colPath), where('ownerId', '==', uid), limit(150));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: TopologyOverrideRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? ''),
          action: (data.action as TopologyOverrideRecord['action']) || 'add_node',
          category: (data.category as TopologyOverrideRecord['category']) || 'isp',
          targetId: String(data.targetId ?? ''),
          switchId: String(data.switchId ?? ''),
          label: String(data.label ?? ''),
          secondaryValue: String(data.secondaryValue ?? ''),
          vlan: String(data.vlan ?? ''),
          speedGbps: Number(data.speedGbps ?? 0),
          createdAt: tsToIso(data.createdAt),
          updatedAt: tsToIso(data.updatedAt),
        };
      });
      const priority: Record<TopologyOverrideRecord['action'], number> = {
        add_node: 0,
        edit_port: 1,
        edit_device: 2,
      };
      items.sort((a, b) => {
        const pa = priority[a.action] ?? 9;
        const pb = priority[b.action] ?? 9;
        if (pa !== pb) return pa - pb;
        return (a.updatedAt || a.createdAt || '').localeCompare(b.updatedAt || b.createdAt || '');
      });
      onData(items);
    },
    (error) => {
      onError(error.message);
      handleFirestoreError(error, OperationType.LIST, colPath);
    }
  );
}

export async function saveTopologyOverride(
  ownerId: string,
  input: {
    id?: string;
    action: 'add_node' | 'edit_port' | 'edit_device';
    category: TopologyOverrideRecord['category'];
    targetId: string;
    switchId: string;
    label: string;
    secondaryValue: string;
    vlan: string;
    speedGbps: number;
  }
) {
  const cleanLabel = input.label.trim().slice(0, 80);
  const cleanSecondary = input.secondaryValue.trim().slice(0, 80);
  const cleanVlan = input.vlan.trim().slice(0, 60);
  const cleanSpeed = Math.max(0, Math.min(400, Number(input.speedGbps) || 0));

  if (input.id) {
    const path = `topologyOverrides/${input.id}`;
    try {
      await updateDoc(doc(db, 'topologyOverrides', input.id), {
        label: cleanLabel,
        secondaryValue: cleanSecondary,
        vlan: cleanVlan,
        speedGbps: cleanSpeed,
        updatedAt: serverTimestamp(),
      });
      return input.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  const id = sanitizeId('ov');
  const path = `topologyOverrides/${id}`;
  try {
    await setDoc(doc(db, 'topologyOverrides', id), {
      ownerId,
      action: input.action,
      category: input.category,
      targetId: safeDeviceId(input.targetId),
      switchId: input.switchId.trim().slice(0, 20),
      label: cleanLabel,
      secondaryValue: cleanSecondary,
      vlan: cleanVlan,
      speedGbps: cleanSpeed,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveConfigBackupAudit(
  ownerId: string,
  input: {
    deviceId: string;
    deviceName: string;
    trigger: 'manual' | 'scheduled';
    checksum: string;
    sizeBytes: number;
    lineCount: number;
    status: 'success' | 'failed';
    exportFormat?: 'CFG' | 'CSV' | 'JSON' | 'NONE';
  }
) {
  const id = sanitizeId('bak');
  const path = `configBackups/${id}`;
  try {
    await setDoc(doc(db, 'configBackups', id), {
      ownerId,
      deviceId: safeDeviceId(input.deviceId),
      deviceName: input.deviceName.trim().slice(0, 100),
      trigger: input.trigger,
      checksum: input.checksum.replace(/[^a-fA-F0-9]/g, '').slice(0, 64) || '00000000',
      sizeBytes: Math.max(0, Math.min(10000000, Math.round(input.sizeBytes))),
      lineCount: Math.max(0, Math.min(200000, Math.round(input.lineCount))),
      status: input.status,
      exportFormat: input.exportFormat || 'NONE',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeAuditLogs(
  uid: string,
  email: string | null,
  emailVerified: boolean,
  onData: (rows: import('../types/soc.ts').AuditLogRecord[]) => void,
  onError: (msg: string) => void
): Unsubscribe {
  const colPath = 'auditLogs';
  const admin = isAdminUser(email, emailVerified);
  const q = admin
    ? query(collection(db, colPath), limit(150))
    : query(collection(db, colPath), where('ownerId', '==', uid), limit(150));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: import('../types/soc.ts').AuditLogRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? ''),
          source: 'firestore',
          action: String(data.action ?? ''),
          category: (data.category as import('../types/soc.ts').AuditLogRecord['category']) || 'security',
          targetId: String(data.targetId ?? ''),
          targetName: String(data.targetName ?? ''),
          actor: String(data.actor ?? ''),
          severity: (data.severity as Severity) || 'info',
          details: String(data.details ?? ''),
          timestamp: tsToIso(data.createdAt),
        };
      });
      items.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
      onData(items);
    },
    (error) => {
      onError(error.message);
      handleFirestoreError(error, OperationType.LIST, colPath);
    }
  );
}

export async function recordAuditLog(
  ownerId: string,
  input: {
    action: string;
    category: import('../types/soc.ts').AuditLogRecord['category'];
    targetId: string;
    targetName: string;
    actor: string;
    severity: Severity;
    details: string;
  }
) {
  const id = sanitizeId('aud');
  const path = `auditLogs/${id}`;
  try {
    await setDoc(doc(db, 'auditLogs', id), {
      ownerId,
      action: input.action.trim().slice(0, 80) || 'soc_action',
      category: input.category,
      targetId: input.targetId.trim().slice(0, 80),
      targetName: input.targetName.trim().slice(0, 120),
      actor: input.actor.trim().slice(0, 120) || 'Operator',
      severity: input.severity,
      details: input.details.trim().slice(0, 500),
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}



