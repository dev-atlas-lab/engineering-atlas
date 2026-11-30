import type { ConceptContentModule, LabBody, LessonBody } from '../../types';

const configMapsOverview: LessonBody = {
  learningObjectives: [
    'Create a ConfigMap and consume it from a Pod',
    'Distinguish ConfigMaps from Secrets and from image-baked configuration',
  ],
  sections: [
    {
      heading: 'Configuration, decoupled from the image',
      blocks: [
        {
          type: 'paragraph',
          text: 'A ConfigMap is a Kubernetes object that holds non-confidential configuration data as key/value pairs or whole files. Pods consume it as environment variables or mounted files. This decouples configuration from the container image — the same image can be deployed to dev, staging, and prod with three different ConfigMaps.',
        },
        {
          type: 'code',
          language: 'yaml',
          caption: 'A ConfigMap and a Pod consuming it',
          code: `apiVersion: v1
kind: ConfigMap
metadata:
  name: app-config
data:
  LOG_LEVEL: debug
  app.properties: |
    cache.ttl=60s
    feature.new-ui=true
---
apiVersion: v1
kind: Pod
metadata:
  name: app
spec:
  containers:
    - name: app
      image: app:1.0
      envFrom:
        - configMapRef:
            name: app-config
      volumeMounts:
        - name: config-files
          mountPath: /etc/app
  volumes:
    - name: config-files
      configMap:
        name: app-config`,
        },
      ],
    },
    {
      heading: 'What changes when the ConfigMap changes',
      blocks: [
        {
          type: 'list',
          items: [
            'Env-var consumption: fixed at Pod startup. Updating the ConfigMap does NOT retroactively update env vars; the Pod has to be restarted.',
            'Volume-mount consumption: files on disk are updated (within a minute or so), but the application still needs to re-read them to notice.',
            'Neither mode is "hot" — a change to a ConfigMap does not automatically ripple through to a running Pod\'s behavior without application-level work or a Pod restart.',
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'The common pattern is "trigger a rolling restart when the ConfigMap changes" — e.g. add an annotation on the Deployment with a hash of the ConfigMap content, so any change to the content changes the Pod spec and triggers a rollout. Tools like Reloader automate this.',
        },
      ],
    },
  ],
};

const appConfigManifest = `apiVersion: v1
kind: ConfigMap
metadata:
  name: app-config
  namespace: atlas-lab-07
data:
  APP_COLOR: blue
  APP_MODE: production
  app.properties: |
    feature.flag.darkmode=true
    cache.ttl.seconds=300
    connection.timeout=5s
`;

const appSecretManifest = `apiVersion: v1
kind: Secret
metadata:
  name: app-secret
  namespace: atlas-lab-07
type: Opaque
stringData:
  DB_PASSWORD: "AtlasLabSecurePass2026!"
  API_KEY: "live-k8s-api-key-998811"
`;

const configDemoDeploymentManifest = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: config-demo
  namespace: atlas-lab-07
  labels:
    app: config-demo
spec:
  replicas: 1
  selector:
    matchLabels:
      app: config-demo
  template:
    metadata:
      labels:
        app: config-demo
    spec:
      containers:
        - name: web
          image: nginx:1.27-alpine
          ports:
            - containerPort: 80
          env:
            - name: APP_COLOR
              valueFrom:
                configMapKeyRef:
                  name: app-config
                  key: APP_COLOR
            - name: DB_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: app-secret
                  key: DB_PASSWORD
          envFrom:
            - secretRef:
                name: app-secret
          volumeMounts:
            - name: config-volume
              mountPath: /etc/app/config
              readOnly: true
      volumes:
        - name: config-volume
          configMap:
            name: app-config
`;

const configMapsAndSecretsLab: LabBody = {
  difficulty: 'intermediate',
  estimatedTime: '35 minutes',
  description:
    'Declare and consume ConfigMaps and Secrets in a dedicated namespace, inject configuration through environment variables (env and envFrom) and read-only volume mounts, observe the difference between immutable container environment variables and live volume projections, and synchronize runtime changes via a rolling restart.',
  learningObjectives: [
    'Declare and create ConfigMaps and Secrets using declarative YAML manifests in an isolated namespace.',
    'Inject configuration into Pods using individual environment variable references (valueFrom), bulk environment variables (envFrom), and read-only volume mounts.',
    'Understand the operational difference between live volume projection (kubelet symlink updates) and immutable container environment variables.',
    'Safely update cluster configuration and trigger a rolling restart to propagate changes across workload replicas.',
  ],
  prerequisites: [
    {
      type: 'concept',
      id: 'configmaps',
      label: 'ConfigMaps',
      description: 'Understanding decoupled non-confidential configuration in Kubernetes.',
    },
    {
      type: 'concept',
      id: 'secrets',
      label: 'Secrets',
      description: 'Understanding sensitive configuration data and base64 encoding principles.',
    },
    {
      type: 'concept',
      id: 'pod',
      label: 'Pods',
      description: 'Understanding container environment variables and volume mounts.',
    },
    {
      type: 'concept',
      id: 'deployment',
      label: 'Deployments',
      description: 'Understanding rolling restarts and workload lifecycle management.',
    },
  ],
  content: {
    environment: [
      {
        tool: 'kubectl',
        version: '1.29+',
        installUrl: 'https://kubernetes.io/docs/tasks/tools/',
        verifyCommand: 'kubectl config current-context',
      },
    ],
    starterFiles: [
      {
        filename: 'app-config.yaml',
        language: 'yaml',
        description:
          'ConfigMap manifest for namespace atlas-lab-07 containing scalar key-value pairs (APP_COLOR, APP_MODE) and a multiline file block (app.properties).',
        content: appConfigManifest,
      },
      {
        filename: 'app-secret.yaml',
        language: 'yaml',
        description:
          'Opaque Secret manifest for namespace atlas-lab-07 using stringData for human-readable declaration of DB_PASSWORD and API_KEY.',
        content: appSecretManifest,
      },
      {
        filename: 'config-demo-deployment.yaml',
        language: 'yaml',
        description:
          'Single-replica Deployment running nginx:1.27-alpine consuming config via env (valueFrom), envFrom (bulk secret import), and a read-only volume mounted at /etc/app/config.',
        content: configDemoDeploymentManifest,
      },
    ],
    tasks: [
      {
        id: 'lab-07-task-1',
        title: 'Create Namespace and Declaratively Provision ConfigMap and Secret',
        instructions:
          'Verify your active kubeconfig context points to your local lab cluster, create the dedicated atlas-lab-07 namespace, save app-config.yaml and app-secret.yaml to your working directory, and apply them. Inspect the stored objects to compare plaintext ConfigMap data with Kubernetes base64 Secret encoding.',
        commands: [
          {
            command: 'kubectl config current-context',
            platform: 'any',
            description: 'Confirm your active context targets your local development cluster (such as kind-atlas-lab or minikube).',
            expectedOutput: 'kind-atlas-lab',
          },
          {
            command: 'kubectl create namespace atlas-lab-07',
            platform: 'any',
            description: 'Create an isolated namespace for Lab 7 resources.',
            expectedOutput: 'namespace/atlas-lab-07 created',
          },
          {
            command: 'kubectl apply -f app-config.yaml',
            platform: 'any',
            description: 'Create the app-config ConfigMap in atlas-lab-07.',
            expectedOutput: 'configmap/app-config created',
          },
          {
            command: 'kubectl apply -f app-secret.yaml',
            platform: 'any',
            description: 'Create the app-secret Secret in atlas-lab-07.',
            expectedOutput: 'secret/app-secret created',
          },
          {
            command: 'kubectl get configmap app-config -n atlas-lab-07 -o yaml',
            platform: 'any',
            description: 'Inspect the stored ConfigMap manifest to verify scalar values and the multiline app.properties block.',
            expectedOutput:
              'apiVersion: v1\ndata:\n  APP_COLOR: blue\n  APP_MODE: production\n  app.properties: |\n    feature.flag.darkmode=true\n    cache.ttl.seconds=300\n    connection.timeout=5s\nkind: ConfigMap\nmetadata:\n  name: app-config\n  namespace: atlas-lab-07',
          },
          {
            command: 'kubectl get secret app-secret -n atlas-lab-07 -o yaml',
            platform: 'any',
            description: 'Inspect the stored Secret and notice that stringData was converted to base64-encoded values in the data field.',
            expectedOutput:
              'apiVersion: v1\ndata:\n  API_KEY: bGl2ZS1rOHMtYXBpLWtleS05OTg4MTE=\n  DB_PASSWORD: QXRsYXNMYWJTZWN1cmVQYXNzMjAyNiE=\nkind: Secret\nmetadata:\n  name: app-secret\n  namespace: atlas-lab-07\ntype: Opaque',
          },
          {
            command: 'kubectl get secret app-secret -n atlas-lab-07 -o jsonpath="{.data.DB_PASSWORD}" | base64 -d',
            platform: 'bash',
            platformVariants: {
              bash: 'kubectl get secret app-secret -n atlas-lab-07 -o jsonpath="{.data.DB_PASSWORD}" | base64 -d',
              powershell:
                '[System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String((kubectl get secret app-secret -n atlas-lab-07 -o jsonpath="{.data.DB_PASSWORD}")))',
            },
            description: 'Decode the stored Secret value from base64 to demonstrate that base64 is encoding, not encryption.',
            expectedOutput: 'AtlasLabSecurePass2026!',
          },
        ],
        hints: [
          'Using stringData in Secret manifests allows you to write plaintext values without pre-encoding them; the API Server automatically converts stringData to base64-encoded entries in data upon saving.',
          'Always remember: base64 is reversible encoding, not encryption. Anyone with RBAC read access to Secrets in the namespace can decode the raw secret string.',
        ],
        validationChecklist: [
          'The namespace atlas-lab-07 exists in kubectl get namespaces.',
          'kubectl get configmap app-config -n atlas-lab-07 displays the data keys APP_COLOR, APP_MODE, and app.properties.',
          'kubectl get secret app-secret -n atlas-lab-07 displays the base64-encoded keys API_KEY and DB_PASSWORD.',
          'Decoding DB_PASSWORD returns the plaintext string AtlasLabSecurePass2026!.',
        ],
      },
      {
        id: 'lab-07-task-2',
        title: 'Deploy Workload and Consume Config via env, envFrom, and Volume Mount',
        instructions:
          'Save config-demo-deployment.yaml to your working directory and apply it. Inspect how the container receives individual environment variables from both the ConfigMap (APP_COLOR) and Secret (DB_PASSWORD), bulk-imports environment variables via envFrom (API_KEY), and mounts the full ConfigMap as a read-only directory (/etc/app/config).',
        commands: [
          {
            command: 'kubectl apply -f config-demo-deployment.yaml',
            platform: 'any',
            description: 'Deploy the config-demo workload into namespace atlas-lab-07.',
            expectedOutput: 'deployment.apps/config-demo created',
          },
          {
            command: 'kubectl rollout status deployment/config-demo -n atlas-lab-07',
            platform: 'any',
            description: 'Wait for the deployment Pod to successfully pull the image and reach Running status.',
            expectedOutput: 'deployment "config-demo" successfully rolled out',
          },
          {
            command: 'kubectl exec deployment/config-demo -n atlas-lab-07 -- printenv APP_COLOR',
            platform: 'any',
            description: 'Verify APP_COLOR was populated from app-config via valueFrom.configMapKeyRef.',
            expectedOutput: 'blue',
          },
          {
            command: 'kubectl exec deployment/config-demo -n atlas-lab-07 -- printenv DB_PASSWORD',
            platform: 'any',
            description: 'Verify DB_PASSWORD was populated from app-secret via valueFrom.secretKeyRef.',
            expectedOutput: 'AtlasLabSecurePass2026!',
          },
          {
            command: 'kubectl exec deployment/config-demo -n atlas-lab-07 -- printenv API_KEY',
            platform: 'any',
            description: 'Verify API_KEY was imported from app-secret via envFrom.',
            expectedOutput: 'live-k8s-api-key-998811',
          },
          {
            command: 'kubectl exec deployment/config-demo -n atlas-lab-07 -- ls -la /etc/app/config',
            platform: 'any',
            description: 'List the mounted volume directory and observe the atomic symlink structure created by the kubelet.',
            expectedOutput:
              'total ...\ndrwxrwxrwx    3 root     root          4096 ... .\ndrwxr-xr-x    3 root     root          4096 ... ..\ndrwxr-xr-x    2 root     root          4096 ... ..data\nlrwxrwxrwx    1 root     root            16 ... APP_COLOR -> ..data/APP_COLOR\nlrwxrwxrwx    1 root     root            15 ... APP_MODE -> ..data/APP_MODE\nlrwxrwxrwx    1 root     root            21 ... app.properties -> ..data/app.properties',
          },
          {
            command: 'kubectl exec deployment/config-demo -n atlas-lab-07 -- cat /etc/app/config/app.properties',
            platform: 'any',
            description: 'Read the contents of the mounted app.properties file inside the container.',
            expectedOutput: 'feature.flag.darkmode=true\ncache.ttl.seconds=300\nconnection.timeout=5s',
          },
          {
            command: 'kubectl exec deployment/config-demo -n atlas-lab-07 -- touch /etc/app/config/test.txt',
            platform: 'any',
            description: 'Attempt to create a file inside the mount path to verify readOnly: true enforcement.',
            expectedOutput: 'touch: /etc/app/config/test.txt: Read-only file system',
          },
        ],
        hints: [
          'Notice the ..data symlink inside /etc/app/config: Kubernetes projects ConfigMap keys into files via atomic directory symlinks. When the ConfigMap changes, kubelet updates the ..data symlink atomically to point to a new directory timestamp.',
          'Notice that keys with dots in their name (such as app.properties) are projected as clean filenames on disk, whereas environment variable names are constrained by POSIX identifier rules.',
        ],
        validationChecklist: [
          'kubectl rollout status confirms deployment/config-demo is successfully rolled out.',
          'printenv APP_COLOR prints blue.',
          'printenv DB_PASSWORD prints AtlasLabSecurePass2026!.',
          'printenv API_KEY prints live-k8s-api-key-998811.',
          'cat /etc/app/config/app.properties displays the authored properties content.',
          'touch /etc/app/config/test.txt fails with Read-only file system.',
        ],
      },
      {
        id: 'lab-07-task-3',
        title: 'Observe Live File Projection vs. Static Environment Variables and Trigger Rollout Restart',
        instructions:
          'Update the app-config ConfigMap by changing APP_COLOR to emerald and modifying app.properties. Inspect the container to see that the mounted volume file updates automatically via kubelet sync, while the container environment variable remains frozen at its initial value. Finally, run kubectl rollout restart to propagate the updated environment variables to new Pods.',
        commands: [
          {
            command:
              'kubectl patch configmap app-config -n atlas-lab-07 --type merge -p "{\\"data\\":{\\"APP_COLOR\\":\\"emerald\\",\\"app.properties\\":\\"feature.flag.darkmode=true\\\\ncache.ttl.seconds=600\\\\nconnection.timeout=10s\\\\n\\"}}"',
            platform: 'bash',
            platformVariants: {
              bash:
                'kubectl patch configmap app-config -n atlas-lab-07 --type merge -p "{\\"data\\":{\\"APP_COLOR\\":\\"emerald\\",\\"app.properties\\":\\"feature.flag.darkmode=true\\\\ncache.ttl.seconds=600\\\\nconnection.timeout=10s\\\\n\\"}}"',
              powershell:
                'kubectl patch configmap app-config -n atlas-lab-07 --type merge -p \'{"data":{"APP_COLOR":"emerald","app.properties":"feature.flag.darkmode=true`ncache.ttl.seconds=600`nconnection.timeout=10s`n"}}\'',
            },
            description: 'Patch the app-config ConfigMap in atlas-lab-07 with updated APP_COLOR and cache.ttl values.',
            expectedOutput: 'configmap/app-config patched',
          },
          {
            command: 'kubectl get configmap app-config -n atlas-lab-07 -o jsonpath="{.data.APP_COLOR}"',
            platform: 'any',
            description: 'Verify the ConfigMap object in etcd now reflects the value emerald.',
            expectedOutput: 'emerald',
          },
          {
            command: 'kubectl exec deployment/config-demo -n atlas-lab-07 -- cat /etc/app/config/app.properties',
            platform: 'any',
            description:
              'Read the mounted file. Within kubelet sync period (typically within 10-60 seconds), the file updates automatically on disk.',
            expectedOutput: 'feature.flag.darkmode=true\ncache.ttl.seconds=600\nconnection.timeout=10s',
          },
          {
            command: 'kubectl exec deployment/config-demo -n atlas-lab-07 -- printenv APP_COLOR',
            platform: 'any',
            description:
              'Read the container environment variable and observe that it remains frozen at the initial value (blue).',
            expectedOutput: 'blue',
          },
          {
            command: 'kubectl rollout restart deployment/config-demo -n atlas-lab-07',
            platform: 'any',
            description: 'Trigger a rolling restart of config-demo to replace the Pod and re-read the updated ConfigMap environment variables.',
            expectedOutput: 'deployment.apps/config-demo restarted',
          },
          {
            command: 'kubectl rollout status deployment/config-demo -n atlas-lab-07',
            platform: 'any',
            description: 'Wait for the rolling restart to complete.',
            expectedOutput: 'deployment "config-demo" successfully rolled out',
          },
          {
            command: 'kubectl exec deployment/config-demo -n atlas-lab-07 -- printenv APP_COLOR',
            platform: 'any',
            description: 'Verify the newly created replacement Pod now has the updated APP_COLOR value (emerald).',
            expectedOutput: 'emerald',
          },
        ],
        hints: [
          'Why does the file update while the environment variable does not? The Linux kernel populates process environment variables only when execve() runs at process creation. Once started, a process cannot have its environment modified from the outside. Volume mounts, by contrast, are projected directories on the host filesystem that the kubelet updates via atomic symlink swap.',
          'If your application relies on environment variables for configuration, you must trigger a rolling restart (or use a controller like Reloader) whenever the backing ConfigMap or Secret changes.',
        ],
        validationChecklist: [
          'kubectl get configmap app-config returns emerald for APP_COLOR.',
          'The mounted file /etc/app/config/app.properties updates to cache.ttl.seconds=600 without restarting the container.',
          'The environment variable APP_COLOR remained blue prior to rollout restart.',
          'After kubectl rollout restart, the new Pod reports APP_COLOR as emerald.',
        ],
        verificationCommands: [
          {
            command: 'kubectl get deploy,cm,secret -n atlas-lab-07',
            platform: 'any',
            description: 'Confirm all resources in atlas-lab-07 are healthy and ready.',
            expectedOutput:
              'NAME                          READY   UP-TO-DATE   AVAILABLE   AGE\ndeployment.apps/config-demo   1/1     1            1           5m\n\nNAME                         DATA   AGE\nconfigmap/app-config         3      10m\n\nNAME                         TYPE     DATA   AGE\nsecret/app-secret            Opaque   2      10m',
          },
        ],
      },
    ],
    troubleshooting: [
      {
        id: 'lab-07-ts-missing-configmap-or-secret',
        symptom: 'Pod status shows CreateContainerConfigError or CreateContainerError, and kubectl describe shows configmap "app-config" not found',
        likelyCause:
          'The Deployment manifest was applied before the required ConfigMap or Secret was created in namespace atlas-lab-07, or there is a typo in the resource name.',
        diagnosticCommand: 'kubectl describe pod -l app=config-demo -n atlas-lab-07',
        resolution:
          'Ensure app-config.yaml and app-secret.yaml have been applied inside namespace atlas-lab-07 before or alongside the Deployment. Once the ConfigMap or Secret exists, Kubernetes will automatically transition the Pod from CreateContainerConfigError to Running.',
      },
      {
        id: 'lab-07-ts-env-not-updating',
        symptom: 'The ConfigMap was updated in the cluster, but application logs or printenv show the old configuration values indefinitely.',
        likelyCause:
          'Environment variables are evaluated only once at container startup. Modifying a ConfigMap does not push updates into running processes.',
        diagnosticCommand: 'kubectl get configmap app-config -n atlas-lab-07 -o jsonpath="{.data.APP_COLOR}"',
        resolution:
          'Run kubectl rollout restart deployment/config-demo -n atlas-lab-07 to create new Pods that load the updated values, or architect the application to read configuration from a volume mount instead of environment variables.',
      },
      {
        id: 'lab-07-ts-subpath-volume-update-failure',
        symptom: 'A file mounted from a ConfigMap does not update automatically even after several minutes.',
        likelyCause:
          'The volume mount uses subPath (e.g. volumeMounts.subPath: app.properties). SubPath mounts bind directly to the file inode rather than the directory symlink, disabling automated kubelet synchronization.',
        diagnosticCommand:
          'kubectl get deployment config-demo -n atlas-lab-07 -o jsonpath="{.spec.template.spec.containers[0].volumeMounts}"',
        resolution:
          'Mount the entire ConfigMap directory without subPath (e.g. mountPath: /etc/app/config), allowing the kubelet to maintain and swap the ..data symlink atomically.',
      },
    ],
    cleanupInstructions:
      'Delete the atlas-lab-07 namespace to remove the Deployment, ConfigMap, and Secret created during this lab.',
    cleanupWarning:
      'Deleting namespace atlas-lab-07 permanently removes all workloads, configuration objects, and sensitive secrets within that namespace.',
    cleanupSteps: [
      {
        description: 'Delete the atlas-lab-07 namespace and all contained resources',
        command: 'kubectl delete namespace atlas-lab-07',
        platform: 'any',
        effect: 'Deletes namespace atlas-lab-07, terminating the config-demo Deployment and removing app-config and app-secret cleanly',
        destructive: true,
      },
    ],
  },
};

export const content: ConceptContentModule = {
  lessons: {
    'configmaps-overview': configMapsOverview,
  },
  labs: {
    'k8s-lab-07-configmaps-and-secrets': configMapsAndSecretsLab,
  },
  simulations: {},
};
