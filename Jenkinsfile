
pipeline {
    agent any

    options {
        timestamps()
        disableConcurrentBuilds()
    }

    triggers {
        pollSCM('H/5 * * * *')
    }

    environment {
        PROJECT_DIR = '/home/murkoboy/apps/financialku'
        COMPOSE_PROJECT_NAME = 'financialku'
        ENV_FILE = '.env'
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
            }
        }

        stage('Sync Source') {
            steps {
                sh '''
                    set -e

                    mkdir -p "$PROJECT_DIR"

                    tar \
                        --exclude='./.git' \
                        --exclude='./.env' \
                        -cf - . | tar -xf - -C "$PROJECT_DIR"

                    echo "Source synchronized successfully"
                '''
            }
        }

        stage('Validate Compose') {
            steps {
                sh '''
                    set -e

                    test -f "$PROJECT_DIR/.env"

                    docker compose \
                        -p "$COMPOSE_PROJECT_NAME" \
                        --env-file "$PROJECT_DIR/$ENV_FILE" \
                        -f "$PROJECT_DIR/docker-compose.yml" \
                        config --quiet

                    echo "Docker Compose configuration valid"
                '''
            }
        }

        stage('Build') {
            steps {
                sh '''
                    set -e

                    docker compose \
                        -p "$COMPOSE_PROJECT_NAME" \
                        --env-file "$PROJECT_DIR/$ENV_FILE" \
                        -f "$PROJECT_DIR/docker-compose.yml" \
                        build be
                '''
            }
        }

        stage('Deploy') {
            steps {
                sh '''
                    set -e

                    docker compose \
                        -p "$COMPOSE_PROJECT_NAME" \
                        --env-file "$PROJECT_DIR/$ENV_FILE" \
                        -f "$PROJECT_DIR/docker-compose.yml" \
                        up -d --remove-orphans
                '''
            }
        }

        stage('Verify') {
            steps {
                sh '''
                    set -e

                    echo "Waiting for backend health..."

                    for i in $(seq 1 12); do
                        STATUS=$(docker inspect \
                            --format='{{.State.Health.Status}}' \
                            financialku-be 2>/dev/null || true)

                        echo "Backend status: $STATUS"

                        if [ "$STATUS" = "healthy" ]; then
                            echo "Financialku deployment successful!"
                            docker compose \
                                -p "$COMPOSE_PROJECT_NAME" \
                                --env-file "$PROJECT_DIR/$ENV_FILE" \
                                -f "$PROJECT_DIR/docker-compose.yml" \
                                ps
                            exit 0
                        fi

                        if [ "$STATUS" = "unhealthy" ]; then
                            break
                        fi

                        sleep 5
                    done

                    docker compose \
                        -p "$COMPOSE_PROJECT_NAME" \
                        --env-file "$PROJECT_DIR/$ENV_FILE" \
                        -f "$PROJECT_DIR/docker-compose.yml" \
                        logs --tail=50 be

                    echo "Backend health check failed"
                    exit 1
                '''
            }
        }
    }

    post {
        success {
            echo 'Financialku CI/CD completed successfully!'
        }

        failure {
            echo 'Financialku CI/CD failed. Check the pipeline logs.'
        }
    }
}
